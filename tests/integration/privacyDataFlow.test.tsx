// @vitest-environment jsdom
/** A full AI run through the pane leaves no document text or model output behind. */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LlmProvider, LlmRequest } from "../../src/ai/providers/LlmProvider";
import { loadState, saveState } from "../../src/core/state/persistence";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../src/taskpane/state/usePersistedState";
import WorkspaceRoute from "../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../src/taskpane/workspace/WorkspaceStoreProvider";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../fixtures/noProfileDocument";
import { toneProvider, toneSnapshot, ODD } from "../unit/workspace/toneLensHarness";

const MODEL_SECRET = "MODEL-OUTPUT-MARKER";

const mocks = vi.hoisted(() => ({ provider: undefined as unknown }));

vi.mock("../../src/word/analysisAcquisition", () => ({
  // Notes read for the local check must never reach a prompt (EN-6).
  acquireAnalysisContext: async () => ({
    ...createNoProfileDocumentContext(),
    notes: [{ kind: "footnote", index: 0, text: "Paid 2 + 2 = 5 NOTE-MARKER" }],
  }),
}));
vi.mock("../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES,
}));
vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => toneSnapshot(),
}));
vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => "m",
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => true,
}));

type Answer = (request: LlmRequest, tone: LlmProvider) => Promise<{ text: string; model: string }>;

const sentPrompts: string[] = [];

function provider(answer: Answer): LlmProvider {
  const tone = toneProvider();
  return {
    name: "scripted",
    complete: (request) => {
      sentPrompts.push(request.prompt);
      return answer(request, tone);
    },
  };
}

const wellBehaved: Answer = async (request, tone) =>
  request.systemPrompt?.startsWith("You classify") === true ||
  request.systemPrompt?.startsWith("You check") === true
    ? tone.complete(request)
    : { text: JSON.stringify({ claims: [], note: MODEL_SECRET }), model: "m" };

function capture(): () => string {
  const lines: unknown[] = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void lines.push(args));
  }
  return () => JSON.stringify([lines, { ...window.localStorage }, { ...window.sessionStorage }]);
}

async function runBoth(answer: Answer): Promise<void> {
  mocks.provider = provider(answer);
  const current = loadState();
  saveState({
    ...current,
    settings: {
      ...current.settings,
      toneReviewConsent: true,
      consistencyReviewConsent: true,
      aiConsentRecord: {},
    },
  });
  render(
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        <WorkspaceRoute
          page="workspace"
          hasProfile={false}
          onNavigate={() => undefined}
          onOpenProfile={() => undefined}
          onOpenSettings={() => undefined}
        />
      </WorkspaceStoreProvider>
    </AnnouncementProvider>,
  );
  const send = await screen.findByRole("button", { name: /Send [\d,]+ words and review/ });
  expect(screen.getByText(/Exact text is sent, nothing is stored\./)).toBeInTheDocument();
  expect(screen.getByText(/To: openrouter · m/)).toBeInTheDocument();
  await userEvent.setup().click(send);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel review" })).toBeNull(), {
    timeout: 10_000,
  });
  // A wholly failed run has no result line, so Send is offered again instead.
  await screen.findByRole("button", { name: /Review again|words and review/ });
}

const leaked = ["NOTE-MARKER", ODD, "unquestionably", "w0 w0", MODEL_SECRET];

describe("privacy data flow across a combined run", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    sentPrompts.length = 0;
  });

  it.each([
    ["answers", wellBehaved],
    ["returns unreadable text", async () => ({ text: `${MODEL_SECRET} {`, model: "m" })],
    [
      "fails with the request in its message",
      async (request: LlmRequest) => {
        throw new Error(`rejected: ${request.prompt}`);
      },
    ],
  ] as const)("keeps nothing when the provider %s", async (_label, answer) => {
    const kept = capture();

    await runBoth(answer as Answer);

    const record = kept();
    // The run did send document text, and the capture does see storage.
    expect(sentPrompts.join(" ")).toContain("unquestionably");
    expect(sentPrompts.join(" ")).not.toContain("NOTE-MARKER");
    expect(record).toContain("toneReviewConsent");
    leaked.forEach((marker) => expect(record).not.toContain(marker));
  });
});
