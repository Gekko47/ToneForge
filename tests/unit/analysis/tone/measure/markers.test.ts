import { describe, expect, it } from "vitest";
import { scanSentences } from "../../../../../src/analysis/structure/sentences";
import {
  countMarkers,
  MARKER_CLASSES,
  MARKER_CLASS_IDS,
  matchesTokenPhrase,
  type MarkerClassId,
} from "../../../../../src/analysis/tone/measure/markers";
import { tokenise } from "../../../../../src/analysis/tone/measure/tokenise";

const CLASS_SAMPLES: readonly (readonly [MarkerClassId, string])[] = [
  ["hedges", "The estimate is approximately right."],
  ["boosters", "The report clearly shows the result."],
  ["modalStrong", "The panel must decide."],
  ["modalMedium", "The panel should decide."],
  ["modalWeak", "The panel might decide."],
  ["probabilityPhrases", "The change is likely."],
  ["confidencePhrases", "High confidence was reported."],
  ["limitationMarkers", "The report notes a limitation."],
  ["conditionals", "If the schedule slips, the review follows."],
  ["contractions", "The panel doesn't agree."],
  ["colloquialisms", "The report is basically finished."],
  ["legalistic", "The notice is hereby given."],
  ["firstPersonSingular", "I reviewed the file."],
  ["firstPersonPlural", "We reviewed the file."],
  ["secondPerson", "You should review the file."],
  ["thirdPersonAuthor", "The author reviewed the file."],
  ["reportingVerbs", "The panel stated the position."],
  ["passiveAuxiliaries", "The report was reviewed."],
  ["connectiveAdditive", "The scope is clear and the plan is agreed."],
  ["connectiveContrastive", "The scope is clear but the plan is not."],
  ["connectiveCausal", "The review paused because the evidence was missing."],
  ["connectiveInferential", "Therefore the review is complete."],
  ["connectiveConcessive", "Although the file is short, the review is complete."],
  ["connectiveSequencing", "First the panel read the file."],
  ["connectiveSummary", "In summary the review is complete."],
  ["evaluative", "The report is excellent."],
  ["intensifiers", "The report is very clear."],
  ["stockPhrases", "It is important to note the result."],
];

function markersOf(text: string, maskedRanges: readonly { start: number; end: number }[] = []) {
  return countMarkers(tokenise(text, scanSentences(text), maskedRanges));
}

describe("marker classes", () => {
  it("covers every class with at least one word or phrase", () => {
    expect(CLASS_SAMPLES).toHaveLength(MARKER_CLASS_IDS.length);
    MARKER_CLASS_IDS.forEach((id) => {
      const definition = MARKER_CLASSES[id];
      expect(definition.words.size + definition.phrases.size, id).toBeGreaterThan(0);
    });
  });

  it("counts one occurrence for each marker class", () => {
    CLASS_SAMPLES.forEach(([id, sentence]) => {
      expect(markersOf(sentence)[id], `${id}: ${sentence}`).toBe(1);
    });
  });

  it("prefers the longest phrase and does not double count an inner word", () => {
    const counts = markersOf("Apply unless and until approved.");
    expect(counts.conditionals).toBe(1);
    const summary = markersOf("In summary the review is complete.");
    expect(summary.connectiveSummary).toBe(1);
  });

  it("normalises curly apostrophes in contractions", () => {
    expect(markersOf("We don\u2019t agree.").contractions).toBe(1);
  });

  it("ignores markers inside masked quotation ranges", () => {
    const text = 'The record states "we clearly must not" in full.';
    const start = text.indexOf('"');
    const end = text.lastIndexOf('"') + 1;
    const masked = markersOf(text, [{ start, end }]);
    expect(masked.firstPersonPlural).toBe(0);
    expect(masked.boosters).toBe(0);
    expect(masked.modalStrong).toBe(0);
    const unmasked = markersOf(text);
    expect(unmasked.firstPersonPlural).toBe(1);
    expect(unmasked.boosters).toBe(1);
    expect(unmasked.modalStrong).toBe(1);
  });

  it("matches phrases only inside one sentence", () => {
    const text = "The. Author";
    const tokens = tokenise(text, scanSentences(text));
    expect(matchesTokenPhrase(tokens, 0, ["the", "author"])).toBe(false);
    expect(matchesTokenPhrase(tokens, 0, ["the"])).toBe(true);
    expect(matchesTokenPhrase(tokens, 0, [])).toBe(false);
  });

  it("exposes compiled marker sets and phrase indexes", () => {
    expect(MARKER_CLASSES.hedges.words.has("approximately")).toBe(true);
    expect(MARKER_CLASSES.thirdPersonAuthor.phrases.get("the")?.length ?? 0).toBeGreaterThan(0);
  });

  it("excludes Roman-numeral I after labels from first-person singular", () => {
    expect(markersOf("Part I and Appendix I describe the method.").firstPersonSingular).toBe(0);
    expect(markersOf("Part I describes the method. I reviewed it.").firstPersonSingular).toBe(1);
    expect(markersOf("I reviewed the file.").firstPersonSingular).toBe(1);
  });
});
