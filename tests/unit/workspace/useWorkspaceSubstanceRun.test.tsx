import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as ConsistencyModule from "../../../src/analysis/consistency";
import { ConsistencyReportSchema, type ConsistencyReport } from "../../../src/analysis/consistency";
import { loadState, saveState } from "../../../src/core/state/persistence";
import { revokeFeatureConsent } from "../../../src/taskpane/settings/aiConsentActions";
import { inventedStructure } from "../../helpers/inventedTone";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { useWorkspaceSubstanceRun } from "../../../src/taskpane/workspace/useWorkspaceSubstanceRun";

const mocks = vi.hoisted(() => ({
  getStructuredSnapshot: vi.fn(),
  runConsistencyReview: vi.fn(),
}));

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => undefined,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => "gpt-test",
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => true,
}));

vi.mock("../../../src/analysis/consistency", async (importOriginal) => {
  const actual = await importOriginal<typeof ConsistencyModule>();
  return {
    ...actual,
    runConsistencyReview: (...args: unknown[]) => mocks.runConsistencyReview(...args),
  };
});

interface ReviewRequestShape {
  document: { revision: string; text: string; sections: string[] };
}

interface ReviewOptionsShape {
  currentRevision?: () => Promise<string>;
  signal?: AbortSignal;
  decisionCache?: ConsistencyModule.DecisionCache;
}

function emptyReport(revision: string): ConsistencyReport {
  return ConsistencyReportSchema.parse({
    revision,
    issues: [],
    coverage: {
      complete: true,
      statementsConsidered: 1,
      statementsTotal: 1,
      comparisonsMade: 0,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 0,
      perCheck: {},
      limitations: [],
      modelAdjudicated: 0,
    },
    usedModel: false,
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
  });
}

function snapshot(hash: string, text: string) {
  return {
    contentHash: hash,
    documentId: `doc-${hash}`,
    nodes: [{ type: "paragraph", text }],
  };
}

const SNAPSHOT_ONE = snapshot("hash-1", "One two.");
const SNAPSHOT_TWO = snapshot("hash-2", "One two three four.");

function installConsent(consent: boolean): void {
  const current = loadState();
  saveState({
    ...current,
    settings: { ...current.settings, consistencyReviewConsent: consent, aiConsentRecord: {} },
  });
}

function Harness({
  onResult,
  notes,
  live,
}: Parameters<typeof useWorkspaceSubstanceRun>[0]): React.ReactNode {
  const run = useWorkspaceSubstanceRun({ onResult, notes, live });
  return (
    <div>
      <span data-testid="phase">{run.runPanel.phase}</span>
      <span data-testid="destination">{run.words === null ? "" : `${run.words} words`}</span>
      <span data-testid="message">{run.message ?? ""}</span>
      <span data-testid="notice">{run.notice ?? ""}</span>
      <span data-testid="stale">{String(run.stale)}</span>
      <button type="button" onClick={run.send}>
        Send
      </button>
      <button type="button" onClick={run.recheck}>
        Re-check
      </button>
      <button type="button" onClick={run.cancel}>
        Cancel
      </button>
    </div>
  );
}

function mockMatchingEngine() {
  mocks.runConsistencyReview.mockImplementation(
    async (request: ReviewRequestShape, options: ReviewOptionsShape) => {
      const current = await options.currentRevision?.();
      if (request.document.revision !== current) {
        throw new Error("The document changed during the run.");
      }
      return emptyReport(request.document.revision);
    },
  );
}

async function waitForReady(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByTestId("phase")).toHaveTextContent("ready");
    expect(screen.getByTestId("destination").textContent).toMatch(/words/);
  });
}

describe("useWorkspaceSubstanceRun preflight freshness", () => {
  beforeEach(() => {
    mocks.getStructuredSnapshot.mockReset();
    mocks.runConsistencyReview.mockReset();
    window.localStorage.clear();
    __resetPersistedStore();
    installConsent(true);
  });

  it("uses a fresh snapshot and hash when the document changed before Send", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    mocks.getStructuredSnapshot.mockResolvedValueOnce(SNAPSHOT_ONE).mockResolvedValue(SNAPSHOT_TWO);
    mockMatchingEngine();

    render(<Harness onResult={onResult} />);
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    const sent = mocks.runConsistencyReview.mock.calls[0]?.[0] as ReviewRequestShape;
    expect(sent.document.revision).toBe("hash-2");
    expect(sent.document.text).toContain("three four");
    expect(screen.getByTestId("message")).toHaveTextContent("");

    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2));
    expect(onResult).toHaveBeenCalledTimes(2);
  });

  it("counts the document as it was last read, not as it was at first", async () => {
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT_ONE);
    const { rerender } = render(<Harness onResult={vi.fn()} live={null} />);
    await waitForReady();
    const edited = inventedStructure(["One two three four", "Five six seven"]);
    rerender(<Harness onResult={vi.fn()} live={edited} />);
    expect(screen.getByTestId("destination")).toHaveTextContent("7 words");
  });

  it("says when the words are no longer those it read, until they are read again", async () => {
    installConsent(true);
    mockMatchingEngine();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT_ONE);
    const user = userEvent.setup();
    const same = inventedStructure(["One two."]);
    const edited = inventedStructure(["One two.", "Three is not two."]);
    const stale = () => screen.getByTestId("stale").textContent;
    const { rerender } = render(<Harness onResult={vi.fn()} live={edited} />);
    await waitForReady();
    expect(stale()).toBe("false");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(stale()).toBe("true"));
    rerender(<Harness onResult={vi.fn()} live={same} />);
    expect(stale()).toBe("false");
  });

  it("re-checks an edited document that Word gives no id, and keeps the saved answers", async () => {
    installConsent(true);
    mockMatchingEngine();
    const unnamed = (hash: string, text: string) => ({ ...snapshot(hash, text), documentId: hash });
    mocks.getStructuredSnapshot.mockResolvedValue(unnamed("hash-1", "One two."));
    const user = userEvent.setup();
    render(<Harness onResult={vi.fn()} />);
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1));
    await waitForReady();
    const kept = (mocks.runConsistencyReview.mock.calls[0]?.[1] as ReviewOptionsShape)
      .decisionCache;
    kept?.confirmations.set("k", "corroborated");
    mocks.getStructuredSnapshot.mockResolvedValue(unnamed("hash-2", "One two three."));
    await user.click(screen.getByRole("button", { name: "Re-check" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2));
    expect(kept?.confirmations.size()).toBe(1);
  });

  it("sends notes only when it is given some, read again at Send", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT_ONE);
    mockMatchingEngine();
    const note = { kind: "footnote" as const, index: 0, text: "A note.", sentence: "One two." };
    let given = [note];
    render(<Harness onResult={onResult} notes={() => given} />);
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));

    given = [];
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(2));
    const documents = mocks.runConsistencyReview.mock.calls.map(
      ([request]) => (request as { document: { notes?: unknown } }).document,
    );
    expect(documents[0]).toMatchObject({ notes: [note] });
    expect(documents[1]).not.toHaveProperty("notes");
  });

  it("clears a stale preflight on a stale error so the next Send succeeds", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    mocks.getStructuredSnapshot.mockResolvedValueOnce(SNAPSHOT_ONE).mockResolvedValue(SNAPSHOT_TWO);
    mocks.runConsistencyReview.mockImplementationOnce(
      async (request: ReviewRequestShape, options: ReviewOptionsShape) => {
        const current = await options.currentRevision?.();
        expect(request.document.revision).toBe(current);
        throw new Error("The document changed during the run.");
      },
    );
    mockMatchingEngine();

    render(<Harness onResult={onResult} />);
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(screen.getByTestId("message")).toHaveTextContent(
        "The document changed during the run.",
      ),
    );
    expect(onResult).not.toHaveBeenCalled();
    // The stale preflight is cleared and re-measured before the retry.
    await waitForReady();
    const callsAfterStale = mocks.getStructuredSnapshot.mock.calls.length;
    expect(callsAfterStale).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2);
    expect(mocks.getStructuredSnapshot.mock.calls.length).toBeGreaterThan(callsAfterStale);
  });

  it("retries after a cancellation instead of keeping the cancelled preflight", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT_TWO);
    mocks.runConsistencyReview.mockImplementationOnce(
      async (_request: ReviewRequestShape, options: ReviewOptionsShape) =>
        new Promise<ConsistencyReport>((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => reject(new Error("cancelled")), {
            once: true,
          });
        }),
    );
    mockMatchingEngine();

    render(<Harness onResult={onResult} />);
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.getByTestId("notice")).toHaveTextContent(/cancelled/i));
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2);
  });

  it("re-checks with AI only after a Send, and forgets cached answers on revoke", async () => {
    installConsent(true);
    mockMatchingEngine();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT_ONE);
    const user = userEvent.setup();
    render(<Harness onResult={vi.fn()} />);
    await waitForReady();

    await user.click(screen.getByRole("button", { name: "Re-check" }));
    await waitFor(() => expect(screen.getByTestId("message")).toHaveTextContent("then Send"));
    expect(mocks.runConsistencyReview).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1));
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Re-check" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2));

    const [first, second] = mocks.runConsistencyReview.mock.calls.map(
      (call) => (call[1] as ReviewOptionsShape).decisionCache,
    );
    expect(second).toBe(first);
    first?.confirmations.set("k", "corroborated");
    act(() => revokeFeatureConsent("consistencyReview", "settings"));
    expect(first?.confirmations.size()).toBe(0);
  });
});
