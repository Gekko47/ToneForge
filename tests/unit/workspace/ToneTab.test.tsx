import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { revokeFeatureConsent } from "../../../src/taskpane/settings/aiConsentActions";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import WorkspaceRoute from "../../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../../src/taskpane/workspace/WorkspaceStoreProvider";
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
  decisionProviderFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalModelFromState: () => "m",
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => mocks.configured,
}));

const sendButton = () => screen.findByRole("button", { name: /Send .+ words and review/ });

const row = () => screen.findAllByRole("button", { name: /states? things more firmly/ });
const press = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));

describe("the Tone tab", () => {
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

  it("offers to connect a provider and sends nothing without one", () => {
    setToneConsent(true);
    mocks.configured = false;
    render(<ToneHost />);
    expect(screen.getByRole("button", { name: "Connect an AI provider" })).toBeInTheDocument();
    expect(provider.requests).toHaveLength(0);
  });

  it("measures locally, then lists one row per difference after Send", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    const send = await sendButton();
    expect(screen.getByText(/6 passages/)).toBeInTheDocument();
    expect(provider.requests).toHaveLength(0);

    await userEvent.click(send);
    await userEvent.click((await row())[0]!);
    expect(screen.getByRole("button", { name: "Fix it myself" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Write a replacement" })).toBeEnabled();
    expect(screen.queryByRole("region", { name: "Tone coverage" })).not.toBeInTheDocument();
  });

  it("clears results when consent is withdrawn", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    await userEvent.click(await sendButton());
    await row();
    act(() => {
      revokeFeatureConsent("toneReview", "settings");
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /states? things more firmly/ }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText(/consent was withdrawn/)).toBeInTheDocument();
  });

  it("says when the document changed, and reports a failed run", async () => {
    setToneConsent(true);
    render(<ToneHost />);
    await userEvent.click(await sendButton());
    await row();
    mocks.snapshot.mockResolvedValue(toneSnapshot("changed"));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(
      await screen.findByText("The document has changed since the tone review."),
    ).toBeInTheDocument();

    mocks.provider = { name: "down", complete: () => Promise.reject(new Error("Provider down")) };
    mocks.snapshot.mockResolvedValue(toneSnapshot("again"));
    await press("Review again");
    await userEvent.click(await sendButton());
    expect(
      await screen.findByText(/did not finish: .*Provider down|Provider down/),
    ).toBeInTheDocument();
  });

  it("shows a re-check's answer on the open finding, not only behind it", async () => {
    setToneConsent(true);
    // The results stay above the page; the run controller and its grant do not.
    const view = render(<Returning shown />);
    await userEvent.click(await sendButton());
    await row();
    view.rerender(<Returning shown={false} />);
    view.rerender(<Returning shown />);
    await userEvent.click((await row())[0]!);
    await press("Fix it myself");
    await press("Re-check");
    await waitFor(() =>
      expect(document.querySelector("[data-sheet]")?.textContent).toMatch(
        /Press Send to review again/,
      ),
    );
  });
});

function Returning({ shown }: { shown: boolean }): React.ReactNode {
  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        {shown ? (
          <WorkspaceRoute
            page="tone"
            hasProfile={false}
            onNavigate={() => undefined}
            onOpenProfile={() => undefined}
            onOpenSettings={() => undefined}
          />
        ) : null}
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}
