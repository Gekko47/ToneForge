import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RedactionSettingsSection } from "../../../../src/taskpane/components/RedactionSettingsSection";
import { loadState, saveState, type PersistedState } from "../../../../src/core/state/index";
import { registerFeatureWork } from "../../../../src/taskpane/settings/aiConsentActions";

const AT = "2026-12-19T10:00:00.000Z";

function baseState(overrides: Partial<PersistedState["settings"]> = {}): PersistedState {
  return {
    settings: {
      llmProvider: "mock",
      openAiCredentialMode: "broker",
      autoScan: true,
      consistencyReviewConsent: false,
      semanticOptIn: false,
      toneReviewConsent: false,
      aiConsentRecord: {},
      decisionFallbackPolicy: "unresolved",
      ...overrides,
    },
  } as PersistedState;
}

describe("RedactionSettingsSection", () => {
  it("lists every AI feature with its own switch and disclosure", () => {
    render(<RedactionSettingsSection state={baseState()} onChange={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 2, name: "What may be sent" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Allow Selection" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Allow Substance" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Allow Tone" })).not.toBeChecked();
    // What each one sends is read out with its switch.
    expect(screen.getByRole("switch", { name: "Allow Substance" })).toHaveAccessibleDescription(
      /sends the whole document/i,
    );
  });

  it("shows an inline run-panel grant with its date", () => {
    const state = baseState({
      toneReviewConsent: true,
      aiConsentRecord: {
        toneReview: { action: "granted", at: AT, via: "run-panel" },
      },
    });
    const { container } = render(<RedactionSettingsSection state={state} onChange={vi.fn()} />);

    expect(screen.getByText("Tone — allowed from Full review on 19 Dec 2026")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/unredacted/i);
  });

  it("says a grant made before the record existed has no recorded date", () => {
    render(
      <RedactionSettingsSection
        state={baseState({ semanticOptIn: true, aiConsentRecord: {} })}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Allowed (date not recorded)")).toBeInTheDocument();
  });

  it("grants only the toggled feature through the shared writer", async () => {
    saveState(baseState());
    const onChange = vi.fn();
    render(<RedactionSettingsSection state={loadState()} onChange={onChange} />);

    await userEvent.click(screen.getByRole("switch", { name: "Allow Tone" }));

    const next = onChange.mock.calls[0]?.[0] as PersistedState;
    expect(next.settings.toneReviewConsent).toBe(true);
    expect(next.settings.semanticOptIn).toBe(false);
    expect(next.settings.consistencyReviewConsent).toBe(false);
    expect(next.settings.aiConsentRecord.toneReview).toMatchObject({
      action: "granted",
      via: "settings",
    });
    expect(loadState().settings.toneReviewConsent).toBe(true);
  });

  it("withdraws with the same switch, writes the record, and clears feature work", async () => {
    saveState(
      baseState({
        toneReviewConsent: true,
        aiConsentRecord: {
          toneReview: { action: "granted", at: AT, via: "run-panel" },
        },
      }),
    );
    const cleanup = vi.fn();
    registerFeatureWork("toneReview", cleanup);
    const onChange = vi.fn();
    render(<RedactionSettingsSection state={loadState()} onChange={onChange} />);

    await userEvent.click(screen.getByRole("switch", { name: "Allow Tone" }));

    const next = onChange.mock.calls[0]?.[0] as PersistedState;
    expect(next.settings.toneReviewConsent).toBe(false);
    expect(next.settings.aiConsentRecord.toneReview).toMatchObject({
      action: "revoked",
      via: "settings",
    });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
