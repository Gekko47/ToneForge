import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
} from "../../../../src/ai/providers/LlmProvider";
import ConsistencyReview from "../../../../src/taskpane/pages/ConsistencyReview";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import { RedactionSettingsSection } from "../../../../src/taskpane/components/RedactionSettingsSection";
import { loadState, saveState } from "../../../../src/core/state/persistence";
import { revokeFeatureConsent } from "../../../../src/taskpane/settings/aiConsentActions";

const mocks = vi.hoisted(() => ({
  getStructuredSnapshot: vi.fn(),
  provider: null as unknown as LlmProvider | undefined,
  providerConfigured: true,
  providerName: "openrouter",
  modelName: "gpt-test",
}));

vi.mock("../../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => mocks.modelName,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => mocks.providerName,
  isGeneralRoleConfigured: () => mocks.providerConfigured,
}));

const SNAPSHOT = {
  contentHash: "hash-1",
  nodes: [
    { type: "heading", text: "Intro" },
    { type: "paragraph", text: "Onboarding is manual." },
  ],
};

function installState({ consent = false, provider = true } = {}): void {
  const current = loadState();
  saveState({
    ...current,
    settings: {
      ...current.settings,
      consistencyReviewConsent: consent,
      aiConsentRecord: {},
    },
  });
  mocks.providerConfigured = provider;
}

function installProvider(
  completeImpl?: (request: LlmRequest) => Promise<LlmResponse>,
): ReturnType<typeof vi.fn<(request: LlmRequest) => Promise<LlmResponse>>> {
  const complete = vi.fn(
    completeImpl ??
      ((_request: LlmRequest): Promise<LlmResponse> =>
        Promise.resolve({ text: JSON.stringify({ claims: [] }), model: "spy-model" })),
  );
  mocks.provider = { name: "spy", complete };
  return complete;
}

function pendingOnAbortProvider(): {
  complete: ReturnType<typeof vi.fn<(request: LlmRequest) => Promise<LlmResponse>>>;
  request: () => LlmRequest | undefined;
} {
  let captured: LlmRequest | undefined;
  const complete = vi.fn((request: LlmRequest): Promise<LlmResponse> => {
    captured = request;
    return new Promise<LlmResponse>((_, reject) => {
      const fail = (): void => reject(new Error("aborted by test"));
      if (request.signal?.aborted === true) fail();
      request.signal?.addEventListener("abort", fail, { once: true });
    });
  });
  mocks.provider = { name: "spy", complete };
  return { complete, request: () => captured };
}

function renderPage(overrides: Partial<React.ComponentProps<typeof ConsistencyReview>> = {}) {
  const onResult = vi.fn();
  const props: React.ComponentProps<typeof ConsistencyReview> = {
    onBack: vi.fn(),
    onOpenSettings: vi.fn(),
    result: null,
    onResult,
    ...overrides,
  };
  return {
    onResult,
    ...render(
      <AnnouncementProvider>
        <ConsistencyReview {...props} />
      </AnnouncementProvider>,
    ),
  };
}

const SEND_LABEL = /Send \d+ words and review/;

describe("ConsistencyReview page — run panel and inline consent", () => {
  beforeEach(() => {
    mocks.getStructuredSnapshot.mockReset();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT);
    mocks.provider = undefined;
    mocks.providerConfigured = true;
    mocks.providerName = "openrouter";
    mocks.modelName = "gpt-test";
    installProvider();
    installState();
  });

  it("reads no document and makes no provider call before Allow and Send", async () => {
    const complete = installProvider();
    renderPage();

    expect(screen.getByRole("region", { name: "AI run panel" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Allow" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: SEND_LABEL })).toBeNull();
    expect(document.body.textContent).not.toMatch(/unredacted/i);
    expect(document.body.textContent).not.toMatch(/Extraction was skipped/i);
    expect(mocks.getStructuredSnapshot).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("switch", { name: "Allow" }));

    const stored = loadState();
    expect(stored.settings.consistencyReviewConsent).toBe(true);
    expect(stored.settings.aiConsentRecord.consistencyReview).toMatchObject({
      action: "granted",
      via: "run-panel",
    });
    expect(screen.getByText(/Allowed on \d{1,2} [A-Z][a-z]{2} \d{4}/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Manage in Settings" })).toBeInTheDocument();
    await screen.findByRole("button", { name: SEND_LABEL });
    expect(mocks.getStructuredSnapshot).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();

    render(<RedactionSettingsSection state={loadState()} onChange={vi.fn()} />);
    expect(
      screen.getByText(
        /Substance review — allowed from the Review panel on \d{1,2} [A-Z][a-z]{2} \d{4}/,
      ),
    ).toBeInTheDocument();
  });

  it("sends only from the affirmative Send and always starts extraction", async () => {
    installState({ consent: true });
    const complete = installProvider();
    const { onResult } = renderPage();

    await screen.findByRole("button", { name: SEND_LABEL });
    expect(complete).not.toHaveBeenCalled();
    expect(screen.queryByRole("switch", { name: "Allow" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: SEND_LABEL }));

    await waitFor(() => expect(onResult).toHaveBeenCalled());
    expect(complete).toHaveBeenCalled();
    const firstRequest = complete.mock.calls[0]?.[0] as LlmRequest;
    expect(firstRequest.prompt).toContain("Onboarding is manual.");
    const report = onResult.mock.calls[0]?.[0] as {
      usedModel: boolean;
      coverage: { limitations: string[] };
    };
    expect(report.usedModel).toBe(true);
    expect(report.coverage.limitations.join(" ")).not.toMatch(/Extraction was skipped/i);
    expect(document.body.textContent).not.toMatch(/Extraction was skipped/i);
  });

  it("names Connect when no provider is configured and opens Settings with a return path", async () => {
    installState({ consent: true, provider: false });
    const complete = installProvider();
    const onOpenSettings = vi.fn();
    renderPage({ onOpenSettings });

    expect(screen.getByText(/Allowed \(date not recorded\)/)).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Allow" })).toBeNull();
    expect(screen.queryByRole("button", { name: SEND_LABEL })).toBeNull();
    expect(mocks.getStructuredSnapshot).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Connect an AI provider" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("re-checks persisted consent at Send so a withdrawn flag sends nothing", async () => {
    installState({ consent: false });
    const complete = installProvider();
    renderPage();

    await userEvent.click(screen.getByRole("switch", { name: "Allow" }));
    await screen.findByRole("button", { name: SEND_LABEL });

    const current = loadState();
    saveState({
      ...current,
      settings: { ...current.settings, consistencyReviewConsent: false },
    });
    await userEvent.click(screen.getByRole("button", { name: SEND_LABEL }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/needs its own consent/i);
    expect(complete).not.toHaveBeenCalled();
  });

  it("aborts an active run and clears in-memory data when consent is revoked", async () => {
    installState({ consent: true });
    const { complete, request } = pendingOnAbortProvider();
    const { onResult } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    expect(request()?.signal?.aborted).toBe(false);

    await act(async () => {
      revokeFeatureConsent("consistencyReview", "settings");
      await Promise.resolve();
    });

    expect(request()?.signal?.aborted).toBe(true);
    expect(loadState().settings.consistencyReviewConsent).toBe(false);
    expect(loadState().settings.aiConsentRecord.consistencyReview).toMatchObject({
      action: "revoked",
      via: "settings",
    });
    expect(screen.getByTestId("ai-review-notice")).toHaveTextContent(
      /revoked in AI providers and features/i,
    );
    expect(screen.getByRole("switch", { name: "Allow" })).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(null);
  });

  it("marks a user-cancelled run as partial and announces it through the shell region", async () => {
    installState({ consent: true });
    const { complete, request } = pendingOnAbortProvider();
    const { onResult } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole("button", { name: "Cancel review" }));

    expect(request()?.signal?.aborted).toBe(true);
    await waitFor(() =>
      expect(screen.getByTestId("ai-review-notice")).toHaveTextContent(/cancelled/i),
    );
    expect(screen.getByTestId("ai-review-notice")).toHaveTextContent(/partial/i);
    expect(screen.getByTestId("ai-review-notice")).toHaveTextContent(/do not complete/i);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onResult).not.toHaveBeenCalled();
    const region = document.querySelector('[data-shell-announcement="true"]');
    await waitFor(() => expect(region).toHaveTextContent(/cancelled/i), { timeout: 3000 });
  });

  it("aborts the in-flight run on unmount", async () => {
    installState({ consent: true });
    const { complete, request } = pendingOnAbortProvider();
    const { unmount } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    expect(request()?.signal?.aborted).toBe(false);
    unmount();
    expect(request()?.signal?.aborted).toBe(true);
  });

  it("reuses the session extraction cache for an unchanged document", async () => {
    installState({ consent: true });
    const complete = installProvider();
    const { onResult } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(complete).toHaveBeenCalledTimes(1);

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(2));
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("clears the extraction cache when consent is revoked", async () => {
    installState({ consent: true });
    const complete = installProvider();
    const { onResult } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(complete).toHaveBeenCalledTimes(1);

    await act(async () => {
      revokeFeatureConsent("consistencyReview", "settings");
      await Promise.resolve();
    });
    await userEvent.click(await screen.findByRole("switch", { name: "Allow" }));
    await userEvent.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() =>
      expect(onResult.mock.calls.filter((call) => call[0] !== null)).toHaveLength(2),
    );
    expect(complete).toHaveBeenCalledTimes(2);
  });
});
