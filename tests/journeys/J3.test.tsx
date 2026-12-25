import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "../../src/taskpane/pages/Home";
import type { HomeState } from "../../src/taskpane/pages/homeState";
import { countUserEvents } from "../helpers/journey";
import {
  setToneConsent,
  ToneHost,
  toneProvider,
  toneSnapshot,
} from "../unit/workspace/toneLensHarness";

const mocks = vi.hoisted(() => ({ provider: undefined as unknown, snapshot: vi.fn() }));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.snapshot(),
}));
vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  generalModelFromState: () => "m",
  decisionProviderFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => true,
}));

const HOME: HomeState = {
  setup: { items: [], complete: true, blocksScanning: false },
  deterministic: null,
  semantic: null,
  consistency: null,
  activeDeterministicProfile: null,
  activeSemanticProfile: null,
};

function JourneyHost(): React.ReactNode {
  const [page, setPage] = React.useState("home");
  return page === "home" ? <Home state={HOME} onNavigate={setPage} /> : <ToneHost />;
}

describe("J3 — first Tone result", () => {
  beforeEach(() => {
    mocks.provider = toneProvider();
    mocks.snapshot.mockReset();
    mocks.snapshot.mockResolvedValue(toneSnapshot());
  });

  async function journey(consent: boolean): Promise<number> {
    setToneConsent(consent);
    const counter = countUserEvents();
    render(<JourneyHost />);
    await counter.user.click(screen.getByRole("button", { name: "Review tone" }));
    if (!consent) await counter.user.click(screen.getByRole("button", { name: "Allow Tone" }));
    await counter.user.click(
      await screen.findByRole("button", { name: /Send .+ words and review/ }),
    );
    await screen.findAllByRole("button", { name: /states? things more firmly/ });
    return counter.count;
  }

  it("reaches a result in at most four actions the first time", async () => {
    expect(await journey(false)).toBeLessThanOrEqual(4);
  });

  it("reaches a result in at most two actions afterwards", async () => {
    expect(await journey(true)).toBeLessThanOrEqual(2);
  });
});
