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

    expect(screen.getByRole("heading", { level: 2, name: "AI features" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Selected-text review" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Substance" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Tone" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Allow semantic analysis" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Allow Consistency Review" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Allow Tone review" })).not.toBeChecked();
  });

  it("shows an inline run-panel grant with its date and a Revoke control", () => {
    const state = baseState({
      toneReviewConsent: true,
      aiConsentRecord: {
        toneReview: { action: "granted", at: AT, via: "run-panel" },
      },
    });
    const { container } = render(<RedactionSettingsSection state={state} onChange={vi.fn()} />);

    expect(
      screen.getByText("Tone review — allowed from the Review panel on 19 Dec 2026"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revoke" })).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "Revoke" })).toBeInTheDocument();
  });

  it("grants only the toggled feature through the shared writer", async () => {
    saveState(baseState());
    const onChange = vi.fn();
    render(<RedactionSettingsSection state={loadState()} onChange={onChange} />);

    await userEvent.click(screen.getByRole("switch", { name: "Allow Tone review" }));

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

  it("revokes from the record line, writes the record, and clears feature work", async () => {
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

    await userEvent.click(screen.getByRole("button", { name: "Revoke" }));

    const next = onChange.mock.calls[0]?.[0] as PersistedState;
    expect(next.settings.toneReviewConsent).toBe(false);
    expect(next.settings.aiConsentRecord.toneReview).toMatchObject({
      action: "revoked",
      via: "settings",
    });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
