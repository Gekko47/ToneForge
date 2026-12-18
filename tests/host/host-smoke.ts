/**
 * Test-only in-host smoke page (developer harness; not part of the add-in).
 *
 * Built ONLY by `webpack.dev.js` as `host-smoke.html` and registered by the
 * unique test manifest `tests/host/manifest.smoke.xml`. The production build
 * never emits this entry or page.
 *
 * The page waits for Office readiness, pings Microsoft's local TestServer, runs
 * only the existing read-only capability probe, and posts a small structured
 * result. It never mutates the document and never reads or sends document text
 * or credentials.
 */
import { pingTestServer, sendTestResults } from "office-addin-test-helpers";
import { probeOfficeRuntime } from "../../src/shared/office/diagnostics";
import { probeWordCapabilities } from "../../src/word/capabilityProbe";
import type { WordCapabilities } from "../../src/word/capabilityProbe";
import { initializeOffice } from "../../src/taskpane/officeInit";
import {
  buildHostSmokeResult,
  CLIENT_REQUEST_TIMEOUT_MS,
  evaluateHostSmokeOutcome,
  TEST_SERVER_PORT,
  truncateErrorMessage,
  withClientTimeout,
} from "./hostSmokeResult";

function renderStatus(message: string): void {
  const status = document.getElementById("status");
  if (status) status.textContent = message;
}

async function pingServer(): Promise<boolean> {
  try {
    const response = await withClientTimeout(
      pingTestServer(TEST_SERVER_PORT),
      CLIENT_REQUEST_TIMEOUT_MS,
      "TestServer ping",
    );
    return response.status === 200;
  } catch {
    return false;
  }
}

async function runHostSmoke(): Promise<void> {
  renderStatus("ToneForge host smoke: running…");

  let testServerReachable = false;
  let hostName: string | null = null;
  let hostVersion: string | null = null;
  let platform: string | null = null;
  let capabilities: WordCapabilities | null = null;
  let outcome: { ok: boolean; error: string | null };

  try {
    testServerReachable = await pingServer();
    await initializeOffice();
    const diagnostics = probeOfficeRuntime();
    platform = diagnostics.onReadyPlatform;
    capabilities = await probeWordCapabilities();
    hostName =
      capabilities.hostName === "unknown"
        ? (diagnostics.onReadyHost ?? diagnostics.hostName)
        : capabilities.hostName;
    hostVersion = capabilities.hostVersion ?? diagnostics.hostVersion;
    outcome = evaluateHostSmokeOutcome({
      testServerReachable,
      officeGlobal: diagnostics.officeGlobal,
      wordRun: diagnostics.wordRun,
      hostName: capabilities.hostName,
      supportsInsertText: capabilities.supportsInsertText,
      supportsReplaceText: capabilities.supportsReplaceText,
    });
  } catch (error) {
    outcome = { ok: false, error: truncateErrorMessage(error) };
  }

  const payload = buildHostSmokeResult({
    ok: outcome.ok,
    hostName,
    hostVersion,
    platform,
    testServerReachable,
    capabilities,
    error: outcome.error,
    timestamp: new Date().toISOString(),
  });

  let sent = false;
  try {
    sent = await withClientTimeout(
      Promise.resolve(sendTestResults(payload, TEST_SERVER_PORT)),
      CLIENT_REQUEST_TIMEOUT_MS,
      "TestServer result send",
    );
  } catch {
    sent = false;
  }

  if (outcome.ok && sent) {
    renderStatus(
      "ToneForge host smoke: passed. The result was sent to the local test server; you can close this pane.",
    );
  } else if (!sent) {
    renderStatus(
      `ToneForge host smoke: failed — could not reach the test server on port ${TEST_SERVER_PORT}. ${
        outcome.error ?? ""
      }`.trim(),
    );
  } else {
    renderStatus(
      `ToneForge host smoke: failed — ${outcome.error ?? "the read-only smoke did not pass."}`,
    );
  }
}

void runHostSmoke();
