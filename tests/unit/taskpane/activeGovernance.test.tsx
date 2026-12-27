import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readActiveGovernanceContext } from "../../../src/taskpane/activeGovernance";
import GovernancePolicy from "../../../src/taskpane/pages/GovernancePolicy";

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  selectActiveRecord: vi.fn(),
  savePolicy: vi.fn(),
}));

vi.mock("../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
}));

vi.mock("../../../src/core/state/profileSelectors", () => ({
  selectActiveRecord: (state: unknown) => mocks.selectActiveRecord(state),
  selectGovernancePolicy: (state: { governanceProfiles?: Record<string, unknown> }, id: string) =>
    state.governanceProfiles?.[id] ?? null,
}));

vi.mock("../../../src/taskpane/components/GovernancePolicySection", () => ({
  default: ({
    policy,
    onPolicySaved,
  }: {
    policy: { id: string };
    onPolicySaved: (next: { id: string; version: number }) => void;
  }) => (
    <section aria-label="Governance policy editor">
      <p>Editing {policy.id}</p>
      <button type="button" onClick={() => onPolicySaved({ id: policy.id, version: 2 } as never)}>
        Save policy
      </button>
    </section>
  ),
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

describe("GovernancePolicy page", () => {
  beforeEach(() => {
    mocks.loadState.mockReset();
    mocks.selectActiveRecord.mockReset();
    mocks.savePolicy.mockReset();
  });

  it("renders the policy editor when a record and a policy both exist", () => {
    installStore({
      activeProfileId: "p1",
      record: { id: "p1", name: "House" },
      policy: { id: "g1", version: 1 },
    });

    render(<GovernancePolicy onOpenProfile={() => undefined} />);

    expect(screen.getByRole("region", { name: "Governance policy editor" })).toBeTruthy();
  });

  it("says there is no policy to show rather than rendering an empty form", () => {
    installStore({ activeProfileId: null });

    render(<GovernancePolicy onOpenProfile={() => undefined} />);

    expect(screen.queryByRole("region", { name: "Governance policy editor" })).toBeNull();
    expect(screen.getByRole("heading", { name: "No profile yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add a profile" })).toBeTruthy();
  });

  it("says everything is protected while a profile has no style, and how to change that", () => {
    installStore({ activeProfileId: "p1", record: { id: "p1", name: "Forensic" } });

    render(<GovernancePolicy onOpenProfile={() => undefined} />);

    expect(screen.getByRole("heading", { name: "Everything is protected" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Set the style" })).toBeTruthy();
  });

  it("keeps a saved policy in place instead of re-reading the stale store", async () => {
    /*
     * The section is persisted by its own writer, so the page must trust the
     * value it is handed. Re-reading here would restore the pre-save policy the
     * instant the user saved it.
     */
    installStore({
      activeProfileId: "p1",
      record: { id: "p1", name: "House" },
      policy: { id: "g1", version: 1 },
    });

    render(<GovernancePolicy onOpenProfile={() => undefined} />);
    await userEvent.click(screen.getByRole("button", { name: "Save policy" }));

    const editor = screen.getByRole("region", { name: "Governance policy editor" });
    expect(within(editor).getByText("Editing g1")).toBeTruthy();
    expect(mocks.loadState).toHaveBeenCalledTimes(1);
  });
});
