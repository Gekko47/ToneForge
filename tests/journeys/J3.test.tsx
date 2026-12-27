import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

describe("J3 — first Tone result", () => {
  beforeEach(() => {
    mocks.provider = toneProvider();
    mocks.snapshot.mockReset();
    mocks.snapshot.mockResolvedValue(toneSnapshot());
  });

  async function journey(consent: boolean): Promise<number> {
    setToneConsent(consent);
    const counter = countUserEvents();
    render(<ToneHost />);
    if (!consent) await counter.user.click(screen.getByRole("button", { name: "Allow Tone" }));
    await counter.user.click(
      await screen.findByRole("button", { name: /Send .+ words and review/ }),
    );
    await screen.findAllByRole("button", { name: /states? things more firmly/ });
    return counter.count;
  }

  it("reaches a result in at most three actions the first time", async () => {
    expect(await journey(false)).toBeLessThanOrEqual(3);
  });

  it("reaches a result in one action afterwards", async () => {
    expect(await journey(true)).toBeLessThanOrEqual(1);
  });
});
