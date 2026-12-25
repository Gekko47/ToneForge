import { describe, expect, it } from "vitest";
import {
  governanceHeaderMarkers,
  workspaceHeaderMarkers,
  semanticReviewHeaderMarkers,
  settingsHeaderMarkers,
  styleHeaderMarkers,
  type GovernanceHeaderInput,
  type SemanticReviewHeaderInput,
  type SettingsHeaderInput,
  type StyleHeaderInput,
} from "../../../../src/taskpane/shell/headerMarkers";
import type { WorkspaceSummary } from "../../../../src/taskpane/workspace/useWorkspaceShellState";

/**
 * The review marker mapper (ADR-0138).
 *
 * Pure, so it is tested directly: no React, no Office, no LLM. What is asserted
 * is the contract the header relies on — which markers exist for which state,
 * and in what order — because the strip's height budget assumes a bounded
 * number of them.
 */

const SUMMARY: WorkspaceSummary = {
  open: 3,
  openByLens: { style: 1, tone: 1, substance: 1 },
  scanning: false,
  running: false,
  stale: false,
  error: "none",
  finishedAt: "2026-10-10T16:04:00.000Z",
  sheetOpen: false,
};

describe("workspaceHeaderMarkers", () => {
  it("shows nothing before the workspace has been visited", () => {
    expect(workspaceHeaderMarkers(null)).toEqual([]);
  });

  it("gives the open count of the list", () => {
    expect(workspaceHeaderMarkers(SUMMARY).map((marker) => marker.value)).toEqual(["3 findings"]);
    expect(workspaceHeaderMarkers({ ...SUMMARY, open: 1 })[0]?.value).toBe("1 finding");
  });

  it("says nothing about findings before a review has finished", () => {
    expect(workspaceHeaderMarkers({ ...SUMMARY, finishedAt: null })).toEqual([]);
  });

  it("puts the error first and never exceeds two markers", () => {
    const markers = workspaceHeaderMarkers({ ...SUMMARY, error: "host", stale: true });
    expect(markers.map((marker) => marker.value)).toEqual(["Word unavailable", "Stale"]);
  });

  it("keeps only the warnings while a sheet is open", () => {
    const markers = workspaceHeaderMarkers({ ...SUMMARY, sheetOpen: true, running: true });
    expect(markers.map((marker) => marker.value)).toEqual(["In progress"]);
  });
});

describe("every marker carries a title, because the label hides below 370px", () => {
  /*
   * The marker strip's labels hide below 370px of strip width (ADR-0138). When
   * they are hidden, the tooltip is the only thing that says what the pill is
   * about. This guard asserts every marker produced by every mapper carries a
   * non-empty title, so a future marker cannot be added without one.
   */
  it("workspaceHeaderMarkers: every marker in every branch", () => {
    const summaries: WorkspaceSummary[] = [
      SUMMARY,
      { ...SUMMARY, error: "scan", stale: true },
      { ...SUMMARY, error: "host", scanning: true },
    ];

    for (const summary of summaries) {
      for (const marker of workspaceHeaderMarkers(summary)) {
        expect(marker.title, `marker ${marker.key} should have a title`).toBeTruthy();
      }
    }
  });

  it("styleHeaderMarkers: every marker in every branch", () => {
    const inputs: StyleHeaderInput[] = [
      { profileName: "Tone", profileRevision: 1, hasDraft: true },
      { profileName: "Tone", profileRevision: null, hasDraft: true },
      { profileName: null, profileRevision: null, hasDraft: true },
      { profileName: "Tone", profileRevision: 1, hasDraft: false },
    ];

    for (const input of inputs) {
      for (const marker of styleHeaderMarkers(input)) {
        expect(marker.title, `marker ${marker.key} should have a title`).toBeTruthy();
      }
    }
  });

  it("semanticReviewHeaderMarkers: every marker in every branch", () => {
    const inputs: SemanticReviewHeaderInput[] = [
      { styleName: "Tone", styleRevision: 2, selectionChars: 500, providerConfigured: true },
      { styleName: null, styleRevision: null, selectionChars: 500, providerConfigured: true },
      { styleName: "Tone", styleRevision: null, selectionChars: 500, providerConfigured: true },
      { styleName: "Tone", styleRevision: 2, selectionChars: null, providerConfigured: true },
      { styleName: null, styleRevision: null, selectionChars: null, providerConfigured: false },
    ];

    for (const input of inputs) {
      for (const marker of semanticReviewHeaderMarkers(input)) {
        expect(marker.title, `marker ${marker.key} should have a title`).toBeTruthy();
      }
    }
  });

  it("governanceHeaderMarkers: every marker in every branch", () => {
    const inputs: GovernanceHeaderInput[] = [
      { profileName: "Policy", policyRevision: 1, protectedRangeCount: 3 },
      { profileName: "Policy", policyRevision: null, protectedRangeCount: 1 },
      { profileName: null, policyRevision: null, protectedRangeCount: 0 },
    ];

    for (const input of inputs) {
      for (const marker of governanceHeaderMarkers(input)) {
        expect(marker.title, `marker ${marker.key} should have a title`).toBeTruthy();
      }
    }
  });

  it("settingsHeaderMarkers: every marker in every branch", () => {
    const inputs: SettingsHeaderInput[] = [
      { llmProviderConfigured: false, generalRoleConfigured: false },
      { llmProviderConfigured: false, generalRoleConfigured: true },
      { llmProviderConfigured: true, generalRoleConfigured: false },
      { llmProviderConfigured: true, generalRoleConfigured: true },
    ];

    for (const input of inputs) {
      for (const marker of settingsHeaderMarkers(input)) {
        expect(marker.title, `marker ${marker.key} should have a title`).toBeTruthy();
      }
    }
  });
});
