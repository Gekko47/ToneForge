/** Asking an AI to compare opinions with an earlier report: permission, Send and Stop. */
import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as RoleModule from "../../../src/taskpane/settings/toneRole";
import type * as ProviderModule from "../../../src/taskpane/settings/providerComposition";
import { compareReports } from "../../../src/analysis/earlier/compareReports";
import { loadState, saveState } from "../../../src/core/state/persistence";
import {
  grantFeatureConsent,
  revokeFeatureConsent,
} from "../../../src/taskpane/settings/aiConsentActions";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import AskViews from "../../../src/taskpane/workspace/components/AskViews";
import { useViewsAsked } from "../../../src/taskpane/workspace/useViewsAsked";
import { decisionProvider } from "../../helpers/decisionProvider";
import { inventedStructure } from "../../helpers/inventedTone";

const mocks = vi.hoisted(() => ({ role: vi.fn(), provider: vi.fn() }));
vi.mock("../../../src/taskpane/settings/toneRole", async (original) => ({
  ...(await original<typeof RoleModule>()),
  toneRoleFromState: mocks.role,
}));
vi.mock("../../../src/taskpane/settings/providerComposition", async (original) => ({
  ...(await original<typeof ProviderModule>()),
  decisionProviderFromState: mocks.provider,
}));

const comparison = compareReports(
  [
    { text: "Opinion", heading: true },
    {
      text: "In my opinion the crack in the wall was plain to any careful surveyor.",
      heading: false,
    },
  ],
  inventedStructure(["# Opinion", "In my opinion a surveyor could easily miss so fine a crack."]),
);
const connect = vi.fn();

function Asking(): React.ReactNode {
  const { panel, found } = useViewsAsked(comparison, connect);
  return (
    <>
      <p>{`found ${found?.changes.length ?? "nothing"}`}</p>
      {panel === null ? null : <AskViews {...panel} />}
    </>
  );
}

const model = (answers = { same: 0.95, changed: 0.96, agree: 0.01 }) =>
  decisionProvider((name) => answers[name as keyof typeof answers]);

beforeEach(() => {
  __resetPersistedStore();
  const state = loadState();
  saveState({
    ...state,
    settings: { ...state.settings, earlierReviewConsent: false, toneReviewConsent: true },
  });
  mocks.role.mockReturnValue({
    role: "consistency_decision",
    configured: true,
    providerName: "openrouter",
    model: "maker/decider",
  });
});

describe("asking an AI to compare opinions", () => {
  it("asks for its own permission, names the destination, and sends once on Send", async () => {
    const user = userEvent.setup();
    const provider = model();
    mocks.provider.mockReturnValue(provider);
    render(<Asking />);
    expect(screen.queryByRole("button", { name: /^Send/ })).toBeNull();
    expect(screen.getByText("To: OpenRouter · maker/decider")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Allow comparing opinions" }));
    expect(loadState().settings.earlierReviewConsent).toBe(true);
    expect(provider.requests).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Send 2 opinions and compare" }));
    expect(await screen.findByText("found 1")).toBeInTheDocument();
    expect(provider.requests).toHaveLength(1);
    expect(screen.getByText("The AI compared 1 opinion.")).toBeInTheDocument();
  });

  it("offers Settings when there is no model for it", async () => {
    mocks.role.mockReturnValue({
      role: "general",
      configured: true,
      providerName: "openrouter",
      model: "maker/chat",
    });
    render(<Asking />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Open Settings" }));
    expect(connect).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /Send|Allow/ })).toBeNull();
  });

  it("drops what it was told when permission is withdrawn", async () => {
    const user = userEvent.setup();
    mocks.provider.mockReturnValue(model());
    grantFeatureConsent("earlierReview", "settings");
    __resetPersistedStore();
    render(<Asking />);
    await user.click(screen.getByRole("button", { name: /^Send/ }));
    await screen.findByText("found 1");
    act(() => void revokeFeatureConsent("earlierReview", "settings"));
    expect(await screen.findByText("found nothing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Allow comparing opinions" })).toBeInTheDocument();
  });

  it("says so when the provider refuses, and lets the author try again", async () => {
    const user = userEvent.setup();
    mocks.provider.mockReturnValue({
      ...model(),
      complete: () => Promise.reject(new Error("The provider refused the request.")),
    });
    grantFeatureConsent("earlierReview", "settings");
    __resetPersistedStore();
    render(<Asking />);
    await user.click(screen.getByRole("button", { name: /^Send/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The provider refused the request.");
    expect(await screen.findByRole("button", { name: /^Send/ })).toBeEnabled();
  });
});
