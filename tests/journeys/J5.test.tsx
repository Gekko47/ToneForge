import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadState, saveState } from "../../src/core/state/persistence";
import { __resetPersistedStore } from "../../src/taskpane/state/usePersistedState";
import { countUserEvents } from "../helpers/journey";
import {
  ODD,
  setToneConsent,
  ToneHost,
  toneProvider,
  toneSnapshot,
} from "../unit/workspace/toneLensHarness";

const mocks = vi.hoisted(() => ({
  provider: undefined as unknown,
  goTo: vi.fn(async () => ({ moved: true, refused: false })),
  apply: vi.fn(),
  suggest: vi.fn(),
}));
vi.mock("../../src/taskpane/workspace/services/semanticService", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requestSuggestedRewrite: () => mocks.suggest(),
}));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => Promise.resolve(toneSnapshot()),
}));
vi.mock("../../src/taskpane/findingNavigation", () => ({
  goToFinding: () => mocks.goTo(),
}));
vi.mock("../../src/word/selectionScope", () => ({
  readSelectionScope: async () => ({
    status: "ok",
    scope: { anchor: { selectedText: ODD, selectionHash: "h" }, coversWholeParagraph: false },
  }),
}));
vi.mock("../../src/reformat/semanticApply", () => ({
  applyApprovedSemanticRevision: (options: unknown) => mocks.apply(options),
}));
vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  generalModelFromState: () => "m",
  decisionProviderFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalRegistryFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => true,
}));

describe("J5 — acting on a tone difference", () => {
  let provider: ReturnType<typeof toneProvider>;

  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    setToneConsent(true);
    provider = toneProvider();
    mocks.provider = provider;
    mocks.goTo.mockClear();
    mocks.apply.mockReset().mockResolvedValue({ verified: true, refusal: null });
  });

  async function openCard() {
    const counter = countUserEvents();
    render(<ToneHost />);
    await counter.user.click(
      await screen.findByRole("button", { name: /Send .+ words and review/ }),
    );
    await counter.user.click(
      await screen.findByRole("button", { name: /states? things more firmly/ }),
    );
    const sentSoFar = provider.requests.length;
    counter.reset();
    return { counter, sentSoFar };
  }

  it("goes to the passage in one action, without asking a model", async () => {
    const { counter, sentSoFar } = await openCard();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await counter.user.click(screen.getByRole("button", { name: "Fix it myself" }));
    expect(mocks.goTo).toHaveBeenCalled();
    expect(counter.count).toBe(1);
    expect(provider.requests).toHaveLength(sentSoFar);
  });

  it("applies the author's own wording in two actions", async () => {
    const { counter, sentSoFar } = await openCard();
    await counter.user.click(screen.getByRole("button", { name: "Write a replacement" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Replacement wording" }), {
      target: { value: "The delay was caused by the contractor alone." },
    });
    await counter.user.click(screen.getByRole("button", { name: "Apply my replacement" }));
    await vi.waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(1));
    expect(counter.count).toBeLessThanOrEqual(2);
    expect(provider.requests).toHaveLength(sentSoFar);
  });

  it("takes a suggested rewrite in four actions, the send confirmed, after the one-time Allow", async () => {
    const current = loadState();
    saveState({ ...current, settings: { ...current.settings, semanticOptIn: true } });
    mocks.suggest.mockResolvedValue({
      text: "The delay was caused by the contractor alone.",
      message: null,
    });
    const { counter } = await openCard();
    await counter.user.click(screen.getByRole("button", { name: "Write a replacement" }));
    await counter.user.click(
      await screen.findByRole("button", { name: "Ask for a suggested rewrite" }),
    );
    // Sending is confirmed before the paragraph leaves (findings UX §5.5).
    await counter.user.click(screen.getByRole("button", { name: "Send and ask" }));
    await counter.user.click(screen.getByRole("button", { name: "Apply my replacement" }));
    await vi.waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(1));
    expect(counter.count).toBeLessThanOrEqual(4);
  });

  it("skips and restores, one action each", async () => {
    const { counter } = await openCard();
    await counter.user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    await counter.user.click(screen.getByRole("button", { name: "Undo" }));
    // The visible result line; the live region updates on its own timer.
    expect(document.querySelector("[data-outcome]")).toBeNull();
    expect(counter.count).toBe(2);
  });
});
