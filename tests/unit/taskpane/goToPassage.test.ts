/** "Go to" says so when Word cannot select the passage, and only then. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleFinding } from "../../fixtures/sampleDocs";

const mocks = vi.hoisted(() => ({ navigateToFinding: vi.fn(), navigateToNote: vi.fn() }));
vi.mock("../../../src/word/noteReader", () => ({ navigateToNote: mocks.navigateToNote }));
vi.mock("../../../src/word/sourceLocator", () => ({
  navigateToFinding: mocks.navigateToFinding,
}));

import { resetFindingNavigation } from "../../../src/taskpane/findingNavigation";
import { CANNOT_SELECT, goToPassage } from "../../../src/taskpane/workspace/goToPassage";

describe("going to a passage", () => {
  beforeEach(() => resetFindingNavigation());

  it("reports a refusal beside the finding", async () => {
    mocks.navigateToFinding.mockResolvedValue({ navigated: false, message: "internal detail" });
    const report = vi.fn();

    await goToPassage(sampleFinding(), "key-1", report);

    expect(report).toHaveBeenLastCalledWith({ key: "key-1", refused: true, text: CANNOT_SELECT });
  });

  it("only clears an earlier refusal when it works, also a second time", async () => {
    mocks.navigateToFinding.mockResolvedValue({ navigated: true, message: "Selected." });
    const report = vi.fn();
    const finding = sampleFinding();

    await goToPassage(finding, "key-1", report);
    await goToPassage(finding, "key-1", report);

    expect(report.mock.calls).toEqual([[null], [null]]);
  });
  it("goes to the note a passage was compared with, and says so when Word refuses", async () => {
    mocks.navigateToNote.mockResolvedValue({ navigated: false, message: "internal detail" });
    const report = vi.fn();
    const note = { kind: "footnote", index: 2 } as const;
    const finding = {
      ...sampleFinding(),
      deterministic: {
        profilePath: "integrity.notes",
        compared: { label: "Footnote 3", excerpt: "See Figure 9.", note },
      },
    };

    await goToPassage(finding, "key-1", report, false, true);

    expect(mocks.navigateToNote).toHaveBeenCalledWith(note);
    expect(mocks.navigateToFinding).not.toHaveBeenCalled();
    expect(report).toHaveBeenLastCalledWith({ key: "key-1", refused: true, text: CANNOT_SELECT });
  });
});
