/** The author corrects a section's purpose, and lets footnotes be read, where it is said (TN-2, FE-12). */
import React, { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";
import {
  createProfileRecord,
  loadState,
  setActiveProfile,
} from "../../../src/core/state/persistence";
import { loadProtectionDraft, saveProtectionDraft } from "../../../src/core/state/protection";
import ListSheet, {
  type ListSheetKind,
} from "../../../src/taskpane/workspace/components/ListSheets";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { sectionPurposes } from "../../../src/taskpane/workspace/sectionPurposes";
import { useReportSheets } from "../../../src/taskpane/workspace/useReportSheets";
import { reviewToneLocally } from "../../../src/analysis/tone/local/localTone";
import { inventedStructure, REPORT } from "../../helpers/inventedTone";

const LINE = "In my opinion the pump failed because its seal was old.";
const structure = inventedStructure([...REPORT, "# What happened at the pump", LINE]);
const misplaced = () =>
  reviewToneLocally(structure, { purposes: sectionPurposes() }).findings.filter(
    ({ check }) => check === "sectionPurpose",
  );

const rescan = vi.fn();
function Sheet({ kind }: { kind: ListSheetKind }): React.ReactNode {
  const [store] = useState(createWorkspaceStore);
  const { sheets, links } = useReportSheets(
    { structure },
    null,
    store,
    { sheet: kind },
    { onOutcome: vi.fn(), onConnect: vi.fn(), rescan },
  );
  return (
    <>
      <p>{links.map((link) => `${link.kind}:${link.lens}`).join(" ")}</p>
      <ListSheet
        kind={kind}
        onBack={vi.fn()}
        checked={{
          facts: [],
          coverage: [
            {
              label: "Style coverage",
              examined: 1,
              notes: ["Footnotes: not checked."],
              noteSwitch: true,
            },
          ],
        }}
        explained={[]}
        documentStyle={{ rows: [], onSelect: vi.fn() }}
        report={sheets}
        refusal={null}
        minor={null}
      />
    </>
  );
}

beforeEach(() => rescan.mockClear());

describe("what each section is for", () => {
  it("shows the purpose read from the heading, and follows the author's correction", async () => {
    const user = userEvent.setup();
    render(<Sheet kind="sections" />);
    expect(screen.getByText(/sections:tone/)).toBeInTheDocument();
    const choice = screen.getByRole("combobox", { name: "What happened at the pump" });
    expect(misplaced()).toHaveLength(0);

    await user.click(choice);
    await user.click(await screen.findByRole("option", { name: "Order of events" }));

    expect(choice).toHaveTextContent("Order of events");
    // An opinion does not belong in the order of events.
    expect(misplaced()).toHaveLength(1);
  });
});

describe("the footnote switch beside the line that says they were not read", () => {
  it("turns the check on, reads again, and keeps changes that wait", async () => {
    const user = userEvent.setup();
    const { id } = createProfileRecord("P", "2026-01-01T00:00:00.000Z", createEmptyProfile("P"));
    setActiveProfile(id);
    const policy = loadState().governanceProfiles[id];
    if (policy === undefined) throw new Error("No protection");
    const { protection, scope, rules } = policy;
    saveProtectionDraft(id, {
      protection,
      rules,
      scope: { ...scope, includeTextBoxes: !scope.includeTextBoxes },
    });

    render(<Sheet kind="checked" />);
    await user.click(screen.getByRole("checkbox", { name: "Check footnotes against the text" }));

    expect(loadState().governanceProfiles[id]?.scope.checkNotesAgainstText).toBe(true);
    expect(loadState().governanceProfiles[id]?.scope.includeTextBoxes).toBe(scope.includeTextBoxes);
    expect(loadProtectionDraft(id)?.scope).toMatchObject({
      includeTextBoxes: !scope.includeTextBoxes,
      checkNotesAgainstText: true,
    });
    expect(rescan).toHaveBeenCalledTimes(1);
  });
});
