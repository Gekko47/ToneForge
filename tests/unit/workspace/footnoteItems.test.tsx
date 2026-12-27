/** What the author sees of the footnote check: the switch, the counts, and both passages. */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type {
  DeterministicReviewReport,
  NoteCoverage,
} from "../../../src/analysis/deterministic/contracts";
import { checkNotes } from "../../../src/rules/integrity/notes/noteCheck";
import { NoteCheckSwitch } from "../../../src/taskpane/components/NoteCheckSwitch";
import StyleSheetBody from "../../../src/taskpane/workspace/components/StyleSheetBody";
import { footnoteNotes } from "../../../src/taskpane/workspace/coverageNotes";
import { buildStyleItems } from "../../../src/taskpane/workspace/presenters/styleItems";
import { ReviewItemSchema } from "../../../src/taskpane/workspace/reviewItem";
import { notedReport } from "../../helpers/notedReport";

const counts = (over: Partial<NoteCoverage>): NoteCoverage => ({
  status: "read",
  read: 0,
  matches: 0,
  differs: 0,
  unclear: 0,
  unidentified: 0,
  ...over,
});

describe("what was checked: footnotes (FE-12)", () => {
  it("says they were not checked, and where the switch is", () => {
    expect(footnoteNotes(counts({ status: "off" }), true)).toEqual([
      "Footnotes: not checked. Turn on “Check footnotes against the text” in Profile, Protection.",
    ]);
    expect(footnoteNotes(counts({ status: "off" }), false)[0]).toContain("Add a Style profile");
  });

  it("says when Word could not provide them", () => {
    expect(footnoteNotes(counts({ status: "unavailable" }), true)).toEqual([
      "Footnotes: not checked, because Word could not provide them.",
    ]);
  });

  it("accounts for every note that was read", () => {
    const notes = counts({ read: 12, matches: 8, differs: 1, unclear: 3, unidentified: 2 });
    expect(footnoteNotes(notes, true)).toEqual([
      "Footnotes and endnotes: 12 read. 8 match, 1 differs, 3 could not be compared. The purpose of 2 was not recognised.",
    ]);
    expect(footnoteNotes(counts({}), true)).toEqual(["Footnotes: none in this document."]);
  });
});

describe("the footnote switch", () => {
  it("is off until pressed, and says what it does", async () => {
    const onChange = vi.fn();
    render(<NoteCheckSwitch checked={false} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "Check footnotes against the text" });

    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription("Notes are read, never changed.");
    await userEvent.setup().click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("a footnote finding", () => {
  it("shows the sentence and the note, with a way to each and no fix", async () => {
    const { nodes, notes } = notedReport([
      { text: "The cost was £45,000.^", note: "£30,000 + £12,000 = £42,000." },
    ]);
    const { findings } = checkNotes(notes, nodes);
    const goTo = vi.fn();
    const goToNote = vi.fn();
    const { items, onResolution } = buildStyleItems(
      { findings, groups: [], variantGroups: [] } as unknown as DeterministicReviewReport,
      { accept: vi.fn(), goTo, goToNote },
    );
    const item = ReviewItemSchema.parse(items[0]);
    render(
      <StyleSheetBody
        item={item}
        onSelect={(choice) => onResolution(item, choice)}
        selected={undefined}
        onChoose={vi.fn()}
      />,
    );

    expect(item.resolutions.some(({ kind }) => kind === "apply")).toBe(false);
    expect(screen.getByText("£42,000").tagName).toBe("MARK");
    await userEvent.setup().click(screen.getByRole("button", { name: /^Go to .*Footnote 1$/ }));
    expect(goToNote).toHaveBeenCalledWith(findings[0]);
    expect(goTo).not.toHaveBeenCalled();
  });
});
