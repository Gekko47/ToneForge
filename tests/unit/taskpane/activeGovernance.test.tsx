import { describe, expect, it, vi, beforeEach } from "vitest";
import { readActiveGovernanceContext } from "../../../src/taskpane/activeGovernance";

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  selectActiveRecord: vi.fn(),
}));

vi.mock("../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
}));

vi.mock("../../../src/core/state/profileSelectors", () => ({
  selectActiveRecord: (state: unknown) => mocks.selectActiveRecord(state),
  selectGovernancePolicy: (state: { governanceProfiles?: Record<string, unknown> }, id: string) =>
    state.governanceProfiles?.[id] ?? null,
}));

function installStore(options: {
  activeProfileId: string | null;
  record?: unknown;
  policy?: unknown;
}): void {
  mocks.loadState.mockReturnValue({
    version: 11,
    activeProfileId: options.activeProfileId,
    governanceProfiles:
      options.policy === undefined ? {} : { [options.activeProfileId ?? ""]: options.policy },
  });
  mocks.selectActiveRecord.mockReturnValue(options.record ?? null);
}

describe("readActiveGovernanceContext", () => {
  beforeEach(() => {
    mocks.loadState.mockReset();
    mocks.selectActiveRecord.mockReset();
  });

  it("returns the record and the policy that governs it", () => {
    const record = { id: "p1", name: "House" };
    installStore({
      activeProfileId: "p1",
      record,
      policy: { id: "g1", version: 3 },
    });

    const context = readActiveGovernanceContext();

    expect(context.record).toBe(record);
    expect(context.policy).toEqual({ id: "g1", version: 3 });
  });

  it("selects the policy by the record it read, not by a second lookup", () => {
    /*
     * The two calls are paired deliberately. Reading the state and the record
     * separately can pair a just-saved record with the policy that belonged to
     * the previous one, because `saveProfileRecord` rewrites the policy's
     * wrapped style.
     */
    const record = { id: "p1" };
    installStore({ activeProfileId: "p1", record, policy: { id: "g1" } });

    const context = readActiveGovernanceContext();

    expect(mocks.loadState).toHaveBeenCalledTimes(1);
    expect(context.policy?.id).toBe("g1");
  });

  it("reports both halves as absent when no profile is active", () => {
    installStore({ activeProfileId: null });

    const context = readActiveGovernanceContext();

    expect(context.record).toBeNull();
    expect(context.policy).toBeNull();
  });

  it("reports no policy when the active id has no record", () => {
    installStore({ activeProfileId: "p-missing" });

    const context = readActiveGovernanceContext();

    expect(context.record).toBeNull();
    expect(context.policy).toBeNull();
  });
});
