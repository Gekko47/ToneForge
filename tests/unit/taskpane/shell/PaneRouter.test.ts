import { describe, expect, it } from "vitest";
import { v4 as uuidv4 } from "uuid";
import {
  createGovernanceProfile,
  type GovernanceProfile,
} from "../../../../src/core/domain/GovernanceProfile";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { loadState, type PersistedState } from "../../../../src/core/state/persistence";
import { resolveGovernanceProfile } from "../../../../src/taskpane/shell/PaneRouter";

function makeState(
  governanceProfiles: Record<string, GovernanceProfile>,
  activeProfileId: string | null,
  activeGovernanceProfileId: string | null,
): PersistedState {
  return {
    ...loadState(),
    profileRecords: {},
    activeProfileId,
    governanceProfiles,
    governanceHistory: {},
    activeGovernanceProfileId,
  };
}

describe("resolveGovernanceProfile", () => {
  it("uses the first stored profile in active governance, active style, then style ID order", () => {
    const style = StyleProfileSchema.parse(createEmptyProfile("Style"));
    const governance = createGovernanceProfile(style);
    const activeStyleFallback = createGovernanceProfile(style);
    const styleFallback = createGovernanceProfile(style);
    const missingGovernanceId = uuidv4();

    const states = [
      makeState(
        {
          [governance.id]: governance,
          [activeStyleFallback.id]: activeStyleFallback,
          [style.id]: styleFallback,
        },
        activeStyleFallback.id,
        governance.id,
      ),
      makeState(
        {
          [activeStyleFallback.id]: activeStyleFallback,
          [style.id]: styleFallback,
        },
        activeStyleFallback.id,
        missingGovernanceId,
      ),
      makeState({ [style.id]: styleFallback }, missingGovernanceId, missingGovernanceId),
    ];

    expect(states.map((state) => resolveGovernanceProfile(state, style).id)).toEqual([
      governance.id,
      activeStyleFallback.id,
      styleFallback.id,
    ]);
  });

  it("creates a governance profile only when no lookup key has a stored profile", () => {
    const style = StyleProfileSchema.parse(createEmptyProfile("Unseeded"));
    const resolved = resolveGovernanceProfile(makeState({}, uuidv4(), uuidv4()), style);

    expect(resolved.style).toEqual(style);
    expect(resolved.id).not.toBe(style.id);
  });
});
