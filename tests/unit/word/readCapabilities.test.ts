/**
 * Three defects seen only in desktop Word: the style reads were gated on write
 * probes that answered false, underline arrived as a string the finding schema
 * refused, and paragraphs ending in "\r" were read as one line.
 */
import { describe, expect, it } from "vitest";
import { documentOnlyPolicy } from "../../../src/analysis/deterministic/documentOnlyPolicy";
import { findDelimiterPairingIssues } from "../../../src/rules/language";
import { toAnalysisCapabilities } from "../../../src/word/capabilityProbe";
import { underlineFlag } from "../../../src/word/formattingReader";
import { NO_PROFILE_WORD_CAPABILITIES } from "../../fixtures/noProfileDocument";

describe("reading style and paragraph formatting", () => {
  it("lets a read flag open analysis without opening the write flag", () => {
    const probed = {
      ...NO_PROFILE_WORD_CAPABILITIES,
      supportsStyles: false,
      supportsParagraphFormat: false,
      supportsStyleRead: true,
      supportsParagraphFormatRead: true,
    };
    expect(toAnalysisCapabilities(probed)).toMatchObject({
      supportsStyles: true,
      supportsParagraphFormat: true,
    });
    expect(probed.supportsStyles).toBe(false);
  });

  it.each([
    ["None", false],
    ["Single", true],
    ["Mixed", null],
    [true, true],
    [undefined, null],
  ])("reads underline %s as %s", (value, flag) => {
    expect(underlineFlag(value)).toBe(flag);
  });

  it("finds an unclosed quote in text that separates paragraphs with a carriage return", () => {
    const text = "She said \u201Cyes\u201D.\rThe note says \u201Cwait.\rHe said \u201Cno\u201D.";
    const found = findDelimiterPairingIssues({
      text,
      rules: documentOnlyPolicy().profile.language,
    });
    expect(found.map((finding) => finding.range.start)).toEqual([text.indexOf("\u201Cwait")]);
  });
});
