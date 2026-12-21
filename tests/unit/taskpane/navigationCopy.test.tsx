import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PersistedState } from "../../../src/core/state/persistence";
import Home from "../../../src/taskpane/pages/Home";
import type { HomeState } from "../../../src/taskpane/pages/homeState";
import { ROUTE_GROUPS, ROUTES } from "../../../src/taskpane/routes";
import { setupStatus } from "../../../src/taskpane/setupStatus";

/**
 * Plain-language vocabulary on drawer labels and Home (v2 §3.8, ADR-0161).
 *
 * The banned terms are the engine and calibration vocabulary a user should not
 * meet in navigation or on the Home page. `semantic` is banned as a navigation
 * word; the underlying model code can keep its own identifiers.
 */
const BANNED: readonly { name: string; pattern: RegExp }[] = [
  { name: "deterministic", pattern: /\bdeterministic\b/i },
  { name: "semantic", pattern: /\bsemantic\b/i },
  { name: "baseline", pattern: /\bbaseline\b/i },
  { name: "dimension", pattern: /\bdimension\b/i },
  { name: "adjudication", pattern: /\badjudication\b/i },
  { name: "fingerprint", pattern: /\bfingerprint\b/i },
  { name: "cluster", pattern: /\bcluster\b/i },
  { name: "check id", pattern: /\bC(?:10|[1-9])\b/ },
  { name: "question id", pattern: /\bE-[A-Z]/ },
  { name: "verdict id", pattern: /\bD-[A-Z]/ },
  { name: "unredacted", pattern: /\bunredacted\b/i },
];

function expectPlain(text: string, surface: string): void {
  for (const { name, pattern } of BANNED) {
    expect(pattern.test(text), `${surface} contains banned term "${name}": ${text}`).toBe(false);
  }
}

function missingSetupState(): PersistedState {
  return {
    profileRecords: {},
    activeProfileId: null,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
  } as unknown as PersistedState;
}

function homeState(): HomeState {
  return {
    setup: setupStatus(missingSetupState(), false),
    deterministic: null,
    semantic: null,
    consistency: null,
    activeDeterministicProfile: null,
    activeSemanticProfile: null,
  };
}

function populatedHomeState(): HomeState {
  return {
    setup: setupStatus(missingSetupState(), true),
    deterministic: {
      phase: "clean",
      stale: true,
      findings: [{ id: "f1" }],
      deterministicCoverage: { complete: true, blockers: [] },
    } as unknown as HomeState["deterministic"],
    semantic: { heldChars: 24, preservationRefused: false },
    consistency: {
      issues: [],
      finishedAt: "2026-10-09T10:01:00Z",
    } as unknown as HomeState["consistency"],
    activeDeterministicProfile: { name: "House Style", revision: 3 },
    activeSemanticProfile: { name: "Tone Profile", revision: 1 },
  };
}

describe("plain-language navigation and Home copy", () => {
  it("keeps banned terms out of the drawer labels and group labels", () => {
    expectPlain(ROUTES.map((route) => route.label).join(" · "), "route labels");
    expectPlain(ROUTE_GROUPS.map((group) => group.label).join(" · "), "route groups");
  });

  it("keeps banned terms out of the Home page in the first-run state", () => {
    const { container } = render(<Home state={homeState()} onNavigate={vi.fn()} />);
    expectPlain(container.textContent ?? "", "Home (first run)");
  });

  it("keeps banned terms out of the Home page with profiles and findings present", () => {
    const { container } = render(<Home state={populatedHomeState()} onNavigate={vi.fn()} />);
    expectPlain(container.textContent ?? "", "Home (populated)");
  });
});
