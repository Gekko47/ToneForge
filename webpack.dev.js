import { merge } from "webpack-merge";
import common from "./webpack.common.js";
import { createLocalLlmBroker } from "./scripts/dev-broker.mjs";
import { createDevGatewayBroker } from "./scripts/dev-gateway.mjs";
import path from "path";
import fs from "fs";
import os from "os";
import { fileURLToPath } from "url";
import HtmlWebpackPlugin from "html-webpack-plugin";
import webpack from "webpack";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const requestLogPath = path.resolve(__dirname, "requests.log");

const certDir = path.resolve(os.homedir(), ".office-addin-dev-certs");

/**
 * Whether this process is starting the dev server rather than only compiling.
 *
 * `npm run dev` invokes `webpack serve`; every other consumer of this config —
 * the bundle secret scan in particular — only wants the compiled output. The
 * two must not be conflated, because serving requires a local HTTPS
 * certificate and compiling does not.
 */
const isServe = process.argv.includes("serve");

/**
 * Read the local development certificate.
 *
 * Only ever called when a server is actually being started, so a plain build of
 * this config works on a machine that has never run the add-in — which is every
 * CI runner, and the reason the certificate is not read at module load.
 */
function readDevCertificate() {
  const key = path.resolve(certDir, "localhost.key");
  const cert = path.resolve(certDir, "localhost.crt");
  if (!fs.existsSync(key) || !fs.existsSync(cert)) {
    throw new Error(
      `Missing development certificate in ${certDir}. Run \`npm run sideload\` once to generate it, ` +
        "or use `npm run build` for a bundle-only build that needs no certificate.",
    );
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

// .env is loaded only into the development-server Node process. It is never
// serialized into browser assets; the broker below may use a server-only key.
const envFile = path.resolve(__dirname, ".env");
dotenv.config({ path: envFile });

const publicDevEnv = {
  NODE_ENV: "development",
  PORT: process.env.PORT ?? "3000",
  HTTPS_PORT: process.env.HTTPS_PORT ?? "3001",
  OPENAI_BASE_URL: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  OPENAI_MODEL: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  OPENAI_TIMEOUT_MS: process.env.OPENAI_TIMEOUT_MS ?? "30000",
  OPENAI_MAX_RETRIES: process.env.OPENAI_MAX_RETRIES ?? "2",
  SEMANTIC_STAGE_TIMEOUT_MS: process.env.SEMANTIC_STAGE_TIMEOUT_MS ?? "90000",
  SEMANTIC_REVIEW_MAX_TOKENS: process.env.SEMANTIC_REVIEW_MAX_TOKENS ?? "3000",
  TELEMETRY_DISABLED: process.env.TELEMETRY_DISABLED ?? "1",
  ANALYTICS_ENDPOINT: process.env.ANALYTICS_ENDPOINT ?? "",
  DEBUG_CONSISTENCY: process.env.DEBUG_CONSISTENCY ?? "0",
  // Same-origin path to the dev gateway middleware mounted on the webpack dev
  // server. The gateway client appends /v1/connections/... to this origin.
  LLM_BROKER_URL: "/__toneforge/gateway",
};

const dev = {
  mode: "development",
  devtool: "inline-source-map",
  /*
   * Test-only host smoke page (ADR-0159 Phase 4). It is declared ONLY here so
   * the production build and release package can never emit or reference it.
   * The unique test manifest `tests/host/manifest.smoke.xml` points at
   * `host-smoke.html`; no test hook is present in the shipped taskpane or
   * commands bundles.
   */
  entry: {
    "host-smoke": "./tests/host/host-smoke.ts",
  },
  devServer: {
    static: {
      directory: path.resolve(__dirname, "dist"),
    },
    client: {
      overlay: {
        runtimeErrors: (error) => {
          const message = error?.message ?? "";
          if (
            message.includes("ResizeObserver loop completed with undelivered notifications") ||
            message.includes("ResizeObserver loop limit exceeded") ||
            message.includes("unload") ||
            message.includes("beforeunload")
          ) {
            return false;
          }
          return true;
        },
      },
    },
    // Word desktop hosts the taskpane in a cross-origin iframe and injects
    // Office.js from the host frame. Express defaults to
    // `Cross-Origin-Resource-Policy: same-origin`, which blocks the host
    // bridge (page renders but `Office` stays undefined). Override to
    // `cross-origin` so the Office.js bridge can attach.
    headers: {
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
    // Bind to `localhost` so the manifest's `https://localhost:3000` URL
    // matches the certificate CN. Binding to 127.0.0.1 while requesting
    // `localhost` triggers ERR_CERT_COMMON_NAME_INVALID in Edge WebView2.
    host: "localhost",
    port: 3000,
    // The manifest serves the task pane from `https://localhost:3000`, so the
    // dev server must speak HTTPS with a certificate whose CN is `localhost`.
    // Binding to 127.0.0.1 instead triggers ERR_CERT_COMMON_NAME_INVALID in
    // Edge WebView2.
    ...(isServe
      ? {
          server: {
            type: "https",
            options: readDevCertificate(),
          },
        }
      : {}),
    hot: true,
    open: false,
    // The gateway and broker paths must not be rewritten to index.html by
    // historyApiFallback, or the middleware never sees the request.
    historyApiFallback: {
      index: "/taskpane.html",
      disableDotRule: true,
      rewrites: [
        {
          from: /^\/__toneforge\/.*$/,
          to: (parsedUrl) => parsedUrl.path,
        },
      ],
    },
    // Log every HTTP request so we can see what Word's WebView2 actually
    // requests when it loads the taskpane. The Origin and User-Agent headers
    // are the key signals: a browser tab will show a different UA than
    // Word's embedded Edge WebView2, and the Origin header tells us whether
    // the request is same-origin (host bridge) or cross-origin.
    setupMiddlewares: (middlewares, devServer) => {
      // Written here rather than at module load: a compile of this config is
      // not a dev-server start, and must not leave a log behind.
      fs.appendFileSync(
        requestLogPath,
        `\n--- dev server started ${new Date().toISOString()} ---\n`,
      );
      const requestLogger = (req, res, next) => {
        const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
        const entry = [
          `[${new Date().toISOString()}]`,
          req.method,
          pathname,
          `origin=${req.headers.origin ?? "(none)"}`,
          `ua=${req.headers["user-agent"] ?? "(none)"}`,
          `referer=${req.headers.referer ? new URL(req.headers.referer, "http://localhost").pathname : "(none)"}`,
        ].join(" ");
        fs.appendFileSync(requestLogPath, entry + "\n");
        next();
      };
      const broker = createLocalLlmBroker();
      // Development-only OpenRouter stand-in. The production authentication and
      // broker service is a Phase 6 deliverable; this exists so the provider can
      // be exercised locally without a user key entering the browser bundle.
      const gateway = createDevGatewayBroker();
      devServer?.app?.use(requestLogger, broker, gateway);
      return middlewares;
    },
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: "./src/taskpane/taskpane.html",
      filename: "taskpane.html",
      chunks: ["runtime", "taskpane"],
      inject: "body",
    }),
    // The second page of the ONE pane, reached by the context menu (ADR-0109).
    new HtmlWebpackPlugin({
      template: "./src/taskpane/semantic.html",
      filename: "semantic.html",
      chunks: ["runtime", "semantic"],
      inject: "body",
    }),
    new HtmlWebpackPlugin({
      template: "./src/commands/commands.html",
      filename: "commands.html",
      chunks: ["runtime", "commands"],
      inject: "body",
    }),
    // Test-only page, emitted only by this development config (ADR-0159 Phase 4).
    new HtmlWebpackPlugin({
      template: "./tests/host/host-smoke.html",
      filename: "host-smoke.html",
      chunks: ["runtime", "host-smoke"],
      inject: "body",
    }),
    // Dev-only inert FunctionFile stub for the test manifest: no chunks or
    // scripts, so Word never loads the production commands runtime for it.
    new HtmlWebpackPlugin({
      template: "./tests/host/smoke-commands.html",
      filename: "smoke-commands.html",
      chunks: [],
      inject: false,
    }),
    // Only explicitly allowlisted, non-secret client settings are compiled in.
    new webpack.DefinePlugin({
      "process.env": JSON.stringify(publicDevEnv),
    }),
  ],
  optimization: {
    runtimeChunk: "single",
  },
};

export default merge(common, dev);
