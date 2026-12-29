import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    setupFiles: ["./tests/setup.ts"],
    exclude: ["node_modules", "dist", "build"],
    // Building a page costs more than most tests, so only component tests get one by
    // default. A `.ts` test that needs one starts with `// @vitest-environment jsdom`.
    projects: [
      {
        extends: true,
        test: { name: "node", environment: "node", include: ["tests/**/*.test.ts"] },
      },
      {
        extends: true,
        test: { name: "dom", environment: "jsdom", include: ["tests/**/*.test.tsx"] },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      /*
       * The V8 coverage gate measures the exercised core modules below. The
       * taskpane layer and entrypoint TSX files are intentionally excluded: they
       * are verified by component tests and the production build, not by this
       * gate. Their absence here is not a coverage claim.
       */
      include: [
        "src/analysis/**/*.ts",
        "src/changes/**/*.ts",
        "src/core/**/*.ts",
        "src/formatting/**/*.ts",
        "src/reformat/**/*.ts",
        "src/rules/**/*.ts",
        "src/shared/**/*.ts",
        "src/style/**/*.ts",
        "src/word/**/*.ts",
        "src/ai/**/*.ts",
        "src/commands/**/*.ts",
      ],
      all: false,
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 80,
      },
    },
    mockReset: true,
    clearMocks: true,
    restoreMocks: true,
    // Must exceed the asyncUtilTimeout (20s) in tests/setupDom.ts — otherwise a
    // findByRole that takes >5s under parallel load times out before the find
    // completes, producing intermittent "Test timed out in 5000ms" failures.
    testTimeout: 30_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@tests": path.resolve(__dirname, "tests"),
    },
  },
});
