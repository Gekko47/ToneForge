import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConsistencyReview from "../../../../src/taskpane/pages/ConsistencyReview";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  getStructuredSnapshot: vi.fn(),
  runConsistencyReview: vi.fn(),
}));

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
}));

vi.mock("../../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../../../src/analysis/consistency", () => ({
  CONSISTENCY_DEFAULT_MAX_PER_SUBJECT: 400,
  CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS: 60,
  buildPreflight: (input: { text: string; allowUnredacted: boolean }) => ({
    approximateWords: input.text.split(/\s+/).filter((word) => word.length > 0).length,
    statementCount: 1,
    maxPerSubject: 400,
    maxAdjudications: 60,
    allowUnredacted: input.allowUnredacted,
    redactionList: [],
  }),
  runConsistencyReview: (...args: unknown[]) => mocks.runConsistencyReview(...args),
}));

vi.mock("../../../../src/taskpane/components/AiReviewSection", () => ({
  default: ({
    stage,
    onStart,
    onConfirm,
    onCancelRun,
    message,
    notice,
    providerName,
  }: {
    stage: string;
    onStart: () => void;
    onConfirm: () => void;
    onCancelRun: () => void;
    message: string | null;
    notice?: string | null;
    providerName: string;
  }) => (
    <section aria-label="Consistency Review">
      <p data-testid="stage">{stage}</p>
      <p data-testid="message">{message ?? ""}</p>
      <p data-testid="notice">{notice ?? ""}</p>
      <p data-testid="provider-name">{providerName}</p>
      <button type="button" onClick={onStart}>
        Check Consistency
      </button>
      <button type="button" onClick={onConfirm}>
        Confirm
      </button>
      <button type="button" onClick={onCancelRun}>
        Cancel run
      </button>
    </section>
  ),
}));

function installSettings(overrides: Record<string, unknown> = {}): void {
  mocks.loadState.mockReturnValue({
    settings: {
      llmProvider: "mock",
      openAiBaseUrl: "http://127.0.0.1:8787",
      consistencyReviewConsent: true,
      openAiModel: "gpt-test",
      ...overrides,
    },
    providerConnections: {},
  });
}

describe("ConsistencyReview page", () => {
  beforeEach(() => {
    mocks.loadState.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.runConsistencyReview.mockReset();
    installSettings();
    mocks.getStructuredSnapshot.mockResolvedValue({
      contentHash: "hash-1",
      nodes: [
        { type: "heading", text: "Intro" },
        { type: "paragraph", text: "Onboarding is manual." },
      ],
    });
  });

  it("starts idle and reads no document until asked", async () => {
    /*
     * Reading the document on mount would mean a user who opened the tab had
     * already had their document collected for a review they did not start.
     */
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    expect(screen.getByTestId("stage")).toHaveTextContent("idle");
    expect(mocks.getStructuredSnapshot).not.toHaveBeenCalled();
  });

  it("refuses to read the document at all when consent is absent", async () => {
    installSettings({ consistencyReviewConsent: false });
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));

    expect(mocks.getStructuredSnapshot).not.toHaveBeenCalled();
    expect(screen.getByTestId("message")).toHaveTextContent(/needs its own consent/i);
  });

  it("shows the provider from the effective general role connection, not the legacy field", () => {
    mocks.loadState.mockReturnValue({
      settings: {
        llmProvider: "mock",
        openAiBaseUrl: "http://127.0.0.1:8787",
        consistencyReviewConsent: true,
        openAiModel: "gpt-test",
      },
      llmRoleBindings: {
        general: {
          role: "general",
          provider: "openrouter",
          connectionId: "conn-or",
        },
      },
      providerConnections: {
        "conn-or": {
          connectionId: "conn-or",
          provider: "openrouter",
          authMode: "brokerApiKey",
          status: "connected",
        },
      },
    });
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    expect(screen.getByTestId("provider-name")).toHaveTextContent("openrouter");
  });

  it("opens a preflight that counts the document it will send", async () => {
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));

    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    expect(mocks.getStructuredSnapshot).toHaveBeenCalledTimes(1);
  });

  it("hands the finished report upward rather than keeping it", async () => {
    /*
     * The report belongs to the Dashboard because Deterministic Review's findings
     * list shows it on another tab. A page that kept its own copy would drop the
     * findings the moment the user navigated across to read them.
     */
    const onResult = vi.fn();
    const report = { revision: "hash-1", issues: [], coverage: {}, usedModel: false };
    mocks.runConsistencyReview.mockResolvedValue(report);
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={onResult}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(report));
  });

  it("refuses a send when consent was withdrawn while the preflight was open", async () => {
    /*
     * Consent can be withdrawn in Settings between the disclosure and the send.
     * The engine's own gate is the backstop; this is the check that stops the
     * document leaving at all — so the withdrawal is made through the settings
     * the page actually reads, not by having the engine reject on its behalf.
     * Mocking the rejection tested the engine's message, not this check.
     */
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));

    installSettings({ consistencyReviewConsent: false });
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() =>
      expect(screen.getByTestId("message")).toHaveTextContent(/consent is required/i),
    );
    expect(mocks.runConsistencyReview).not.toHaveBeenCalled();
  });

  it("aborts the in-flight run on unmount", async () => {
    const pending = deferred<unknown>();
    mocks.runConsistencyReview.mockReturnValue(pending.promise);
    const { unmount } = render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const options = mocks.runConsistencyReview.mock.calls[0]?.[1] as
      { signal?: AbortSignal } | undefined;
    expect(options?.signal?.aborted).toBe(false);
    unmount();
    expect(options?.signal?.aborted).toBe(true);
  });

  it("keeps a settled cancellation notice after the progress surface unmounts", async () => {
    const pending = deferred<unknown>();
    mocks.runConsistencyReview.mockReturnValue(pending.promise);
    render(
      <AnnouncementProvider>
        <ConsistencyReview
          onBack={vi.fn()}
          onOpenSettings={vi.fn()}
          result={null}
          onResult={vi.fn()}
        />
      </AnnouncementProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("running"));

    await userEvent.click(screen.getByRole("button", { name: "Cancel run" }));
    const options = mocks.runConsistencyReview.mock.calls[0]?.[1] as
      { signal?: AbortSignal } | undefined;
    expect(options?.signal?.aborted).toBe(true);

    await act(async () => {
      pending.reject(new Error("Consistency run cancelled"));
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    const notice = screen.getByTestId("notice");
    expect(notice).toHaveTextContent(/cancelled/i);
    expect(notice).toHaveTextContent(/partial/i);
    expect(notice).toHaveTextContent(/do not complete/i);
    expect(notice.closest('[role="alert"]')).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("message")).toHaveTextContent("");
    const regions = document.querySelectorAll('[data-shell-announcement="true"]');
    expect(regions).toHaveLength(1);
    await waitFor(() => expect(regions[0]).toHaveTextContent(/cancelled/i), { timeout: 3000 });
  });

  it("ignores a superseded run's late result", async () => {
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    mocks.runConsistencyReview
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const onResult = vi.fn();
    render(
      <ConsistencyReview
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={onResult}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check Consistency" }));
    await waitFor(() => expect(screen.getByTestId("stage")).toHaveTextContent("preflight"));
    onResult.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2);
    const firstOptions = mocks.runConsistencyReview.mock.calls[0]?.[1] as
      { signal?: AbortSignal; isCurrent?: () => boolean } | undefined;
    expect(firstOptions?.signal?.aborted).toBe(true);
    expect(firstOptions?.isCurrent?.()).toBe(false);

    const staleReport = { revision: "hash-1", issues: [], coverage: {}, usedModel: false };
    const freshReport = { revision: "hash-1", issues: [], coverage: {}, usedModel: true };
    await act(async () => {
      first.resolve(staleReport);
      await Promise.resolve();
    });
    expect(onResult).not.toHaveBeenCalled();
    await act(async () => {
      second.resolve(freshReport);
      await Promise.resolve();
    });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(freshReport));
  });

  it("offers a route back to Home", async () => {
    const onBack = vi.fn();
    render(
      <ConsistencyReview
        onBack={onBack}
        onOpenSettings={vi.fn()}
        result={null}
        onResult={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Back to Home" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
