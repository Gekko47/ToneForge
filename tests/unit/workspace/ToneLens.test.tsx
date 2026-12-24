import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { revokeFeatureConsent } from "../../../src/taskpane/settings/aiConsentActions";
import { setToneConsent, ToneHost, toneProvider, toneSnapshot } from "./toneLensHarness";

const mocks = vi.hoisted(() => ({
  snapshot: vi.fn(),
  provider: undefined as unknown,
  configured: true,
}));

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.snapshot(),
}));
vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  generalModelFromState: () => "m",
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => mocks.configured,
}));

const sendButton = () => screen.findByRole("button", { name: /Send .+ words and review/ });

describe("ToneLens", () => {
  let provider: ReturnType<typeof toneProvider>;

  beforeEach(() => {
    provider = toneProvider();
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.provider = provider;
    mocks.configured = true;
    mocks.snapshot.mockReset();
    mocks.snapshot.mockResolvedValue(toneSnapshot());
  });

  it("offers to connect a provider and reads nothing without one", () => {
    setToneConsent(true);
    mocks.configured = false;
    render(<ToneHost />);
    expect(screen.getByRole("button", { name: "Connect an AI provider" })).toBeInTheDocument();
    expect(mocks.snapshot).not.toHaveBeenCalled();
  });

  it("measures locally, then shows one card per difference after Send", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    const send = await sendButton();
    expect(screen.getByText(/6 passages/)).toBeInTheDocument();
    expect(provider.requests).toHaveLength(0);

    await userEvent.click(send);
    expect(await screen.findByRole("region", { name: "Tone overview" })).toBeInTheDocument();
    const card = screen.getByRole("button", { name: /states? things more firmly/ });
    await userEvent.click(card);
    expect(card).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "I’ll fix it myself" })).toBeEnabled();
    expect(screen.queryByRole("region", { name: "Tone coverage" })).not.toBeInTheDocument();
  });

  it("clears results when consent is withdrawn", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    await userEvent.click(await sendButton());
    await screen.findByRole("region", { name: "Tone overview" });
    act(() => {
      revokeFeatureConsent("toneReview", "settings");
    });
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Tone overview" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: /more firmly/ })).not.toBeInTheDocument();
    expect(screen.getByText(/consent was withdrawn/)).toBeInTheDocument();
  });

  it("says when the document changed, and reports a failed run", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    await userEvent.click(await sendButton());
    await screen.findByRole("region", { name: "Tone overview" });
    mocks.snapshot.mockResolvedValue(toneSnapshot("changed"));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByText(/has changed since this review/)).toBeInTheDocument();

    mocks.provider = { name: "down", complete: () => Promise.reject(new Error("Provider down")) };
    mocks.snapshot.mockResolvedValue(toneSnapshot("again"));
    await userEvent.click(await sendButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Provider down");
  });
});
