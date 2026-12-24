import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { scanSentences } from "../../../../../src/analysis/structure/sentences";
import { LONG_SENTENCE_WORDS } from "../../../../../src/analysis/tone/constants";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import { MARKER_CLASS_IDS } from "../../../../../src/analysis/tone/measure/markers";

function quoteRange(text: string): { start: number; end: number } {
  const start = text.indexOf('"');
  const end = text.lastIndexOf('"') + 1;
  return { start, end };
}

describe("computeFeatures on empty and tiny inputs", () => {
  it("returns zeroed features for empty text", () => {
    const features = computeFeatures("", []);
    expect(features.wordCount).toBe(0);
    expect(features.sentenceCount).toBe(0);
    expect(features.sentenceWordMedian).toBe(0);
    expect(features.sentenceWordP90).toBe(0);
    expect(features.longSentenceCount).toBe(0);
    expect(features.longSentenceBoundWords).toBe(LONG_SENTENCE_WORDS);
    expect(features.paragraphWordCounts).toEqual([]);
    expect(features.paragraphCount).toBe(0);
    expect(features.averageParagraphWords).toBe(0);
    expect(features.maxParagraphWords).toBe(0);
    expect(features.sentenceLengths).toEqual([]);
    expect(features.passiveSentences).toBe(0);
    expect(features.conditionalSentences).toBe(0);
    expect(features.hedgeSignalCount).toBe(0);
    expect(features.hedgeSentences).toBe(0);
    expect(features.qualifiedSentences).toBe(0);
    expect(features.questionSentences).toBe(0);
    expect(features.connectiveOpeningSentences).toBe(0);
    expect(features.hits).toEqual({});
    expect(features.toneAvoidHits).toEqual([]);
    expect(MARKER_CLASS_IDS.every((id) => features.markers[id] === 0)).toBe(true);
    expect(MARKER_CLASS_IDS.every((id) => features.markerRates[id] === 0)).toBe(true);
  });

  it("handles a one-word document", () => {
    const features = computeFeatures("Hello", []);
    expect(features.wordCount).toBe(1);
    expect(features.sentenceCount).toBe(1);
    expect(features.sentenceWordMedian).toBe(1);
    expect(features.sentenceWordP90).toBe(1);
    expect(features.paragraphWordCounts).toEqual([1]);
    expect(features.paragraphCount).toBe(1);
    expect(features.averageParagraphWords).toBe(1);
    expect(features.maxParagraphWords).toBe(1);
  });
});

describe("sentence statistics and opener repetition", () => {
  it("computes sentence count, median, p90 and long-sentence count", () => {
    const text =
      "One two three four. One two three four five six seven eight. " +
      "One two three four five six seven eight nine ten.";
    const features = computeFeatures(text, []);
    expect(features.sentenceCount).toBe(3);
    expect(features.sentenceWordMedian).toBe(8);
    expect(features.sentenceWordP90).toBe(10);
    expect(features.longSentenceCount).toBe(0);
  });

  it("counts only sentences above the long-sentence bound", () => {
    const short = `${Array.from({ length: LONG_SENTENCE_WORDS }, () => "word").join(" ")}.`;
    const long = `${Array.from({ length: LONG_SENTENCE_WORDS + 1 }, () => "word").join(" ")}.`;
    expect(computeFeatures(short, []).longSentenceCount).toBe(0);
    expect(computeFeatures(long, []).longSentenceCount).toBe(1);
  });

  it("reports repeated sentence openers deterministically", () => {
    const text =
      "The report is clear. The review is complete. The panel agrees. A further check follows.";
    const features = computeFeatures(text, []);
    expect(features.repeatedOpeners).toEqual([{ opener: "the", count: 3 }]);
    expect(features.openerRepetitionCount).toBe(2);
  });

  it("protects abbreviations, initials and decimals from sentence splits", () => {
    const text = "Dr. Smith wrote to Mr. Jones on 3.5 May. The record was complete.";
    const features = computeFeatures(text, []);
    expect(features.sentenceCount).toBe(2);
    expect(features.wordCount).toBe(13);
  });

  it("keeps titles, companies and dates inside one sentence", () => {
    const text = "Mr. A. Smith of J. Bloggs Ltd. visited St. Mary's on 3 Jan. 2024.";
    const features = computeFeatures(text, []);
    expect(features.sentenceCount).toBe(1);
    expect(features.wordCount).toBe(14);
    expect(features.sentenceLengths).toEqual([14]);
  });
});

describe("punctuation, subordination and passive candidates", () => {
  it("counts parentheticals outside masked ranges", () => {
    const text = "The result (see Table 1) was clear (and final).";
    expect(computeFeatures(text, []).parentheticalCount).toBe(2);
    const masked = "The result (see Table 1) was clear.";
    const range = { start: masked.indexOf("("), end: masked.indexOf(")") + 1 };
    expect(computeFeatures(masked, [range]).parentheticalCount).toBe(0);
    expect(computeFeatures("The result ) was clear.", []).parentheticalCount).toBe(0);
  });

  it("counts subordination markers", () => {
    const text = "Although the file is short, the review follows because it is complete.";
    const features = computeFeatures(text, []);
    expect(features.subordinationCount).toBe(2);
    expect(features.subordinationRate).toBeCloseTo((2 / 12) * 100, 5);
  });

  it("distinguishes passive candidates with and without an agent", () => {
    expect(computeFeatures("The report was reviewed by the panel.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 0,
    });
    expect(computeFeatures("The report was reviewed.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 1,
    });
    expect(computeFeatures("The report was clearly reviewed.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 1,
    });
    expect(computeFeatures("The report was not accepted.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 1,
    });
    expect(computeFeatures("The report was not clearly reviewed.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 1,
    });
    expect(computeFeatures("The decision was made.", [])).toMatchObject({
      passiveCandidateCount: 1,
      agentlessPassiveCount: 1,
    });
    expect(computeFeatures("The report is on the table.", [])).toMatchObject({
      passiveCandidateCount: 0,
      agentlessPassiveCount: 0,
    });
    expect(computeFeatures("The report was indeed clear.", [])).toMatchObject({
      passiveCandidateCount: 0,
      agentlessPassiveCount: 0,
    });
  });

  it("does not treat adjectival -ed words as passive participles", () => {
    expect(computeFeatures("He is tired after the review.", [])).toMatchObject({
      passiveCandidateCount: 0,
      agentlessPassiveCount: 0,
      passiveSentences: 0,
    });
    expect(computeFeatures("The panel is interested in the proposal.", [])).toMatchObject({
      passiveCandidateCount: 0,
      passiveSentences: 0,
    });
  });
});

describe("acronyms, paragraphs, toneAvoid, rates and masks", () => {
  it("counts acronym tokens and their per-100-word rate", () => {
    const features = computeFeatures("The UK panel reviewed ISO standards for EBITDA.", []);
    expect(features.acronymCount).toBe(3);
    expect(features.acronymRate).toBeCloseTo(37.5, 5);
    expect(computeFeatures("I agree.", []).acronymCount).toBe(0);
  });

  it("counts paragraph words from newline-separated paragraphs", () => {
    const text = "First paragraph has five words.\n\nSecond paragraph has five too.\n\n\nThird.";
    const features = computeFeatures(text, []);
    expect(features.paragraphWordCounts).toEqual([5, 5, 1]);
    expect(features.paragraphCount).toBe(3);
    expect(features.maxParagraphWords).toBe(5);
    expect(features.averageParagraphWords).toBeCloseTo(11 / 3, 5);
  });

  it("reports toneAvoid hits with exact spans and ignores masked quotes", () => {
    const text = "We should utilize this robust approach. Utilize it.";
    const features = computeFeatures(text, [], {
      toneAvoid: ["utilize", "robust approach", "unused"],
    });
    expect(features.toneAvoidHits.map((hit) => hit.term)).toEqual([
      "utilize",
      "robust approach",
      "utilize",
    ]);
    expect(features.toneAvoidHits.map((hit) => text.slice(hit.start, hit.end))).toEqual([
      "utilize",
      "robust approach",
      "Utilize",
    ]);
    expect(features.toneAvoidCount).toBe(3);
    expect(features.toneAvoidRate).toBeCloseTo(37.5, 5);

    const quoted = 'The panel said "utilize it" clearly.';
    const masked = computeFeatures(quoted, [quoteRange(quoted)], { toneAvoid: ["utilize"] });
    expect(masked.toneAvoidHits).toEqual([]);
    expect(masked.wordCount).toBe(4);
    expect(masked.markers.boosters).toBe(1);
  });

  it("computes marker rates per 100 words and connective totals", () => {
    const features = computeFeatures("The panel clearly agrees.", []);
    expect(features.markers.boosters).toBe(1);
    expect(features.markerRates.boosters).toBeCloseTo(25, 5);
    expect(computeFeatures("The scope is clear and the plan is agreed.", []).connectiveCount).toBe(
      1,
    );
  });

  it("ignores quotation markers and quoted words entirely", () => {
    const text = 'The record states "we clearly must not" in full.';
    const features = computeFeatures(text, [quoteRange(text)]);
    expect(features.wordCount).toBe(5);
    expect(features.markers.firstPersonPlural).toBe(0);
    expect(features.markers.boosters).toBe(0);
    expect(features.markers.modalStrong).toBe(0);
  });

  it("is deterministic and agrees with supplied shared sentence spans", () => {
    const text =
      "The report is clear. However, the panel clearly must review it.\n\nThe author agrees.";
    const options = { toneAvoid: ["very"] };
    const first = computeFeatures(text, [], options);
    const second = computeFeatures(text, [], options);
    expect(second).toEqual(first);
    expect(computeFeatures(text, [], { ...options, sentences: scanSentences(text) })).toEqual(
      first,
    );
  });

  it("records sentence features, hit spans and capped hits in document order", () => {
    const text =
      "The review asks a question? If the schedule slips, the review may pause. " +
      "The report notes a limitation. However, the review is complete.";
    const features = computeFeatures(text, []);
    expect(features.sentenceLengths).toEqual([5, 8, 5, 5]);
    expect(features.questionSentences).toBe(1);
    expect(features.conditionalSentences).toBe(1);
    expect(features.hedgeSentences).toBe(1);
    expect(features.hedgeSignalCount).toBe(1);
    expect(features.qualifiedSentences).toBe(2);
    expect(features.connectiveOpeningSentences).toBe(1);
    expect(features.passiveSentences).toBe(0);
    expect(features.hits.hedgeSignal?.map((span) => text.slice(span.start, span.end))).toEqual([
      "may",
    ]);
    expect(features.hits.conditionals?.map((span) => text.slice(span.start, span.end))).toEqual([
      "If",
    ]);
    expect(
      features.hits.limitationMarkers?.map((span) => text.slice(span.start, span.end)),
    ).toEqual(["limitation"]);
    expect(
      features.hits.connectiveOpening?.map((span) => text.slice(span.start, span.end)),
    ).toEqual(["However"]);
  });

  it("exposes passive spans from auxiliary through participle", () => {
    const text = "The report was clearly reviewed by the panel.";
    const features = computeFeatures(text, []);
    expect(features.hits.passive?.map((span) => text.slice(span.start, span.end))).toEqual([
      "was clearly reviewed",
    ]);
    expect(features.passiveSentences).toBe(1);
    const active = computeFeatures("The panel reviewed the report.", []);
    expect(active.hits.passive).toBeUndefined();
    expect(active.passiveSentences).toBe(0);
  });

  it("excludes about/above, critical path and adds can't in the token pass", () => {
    const hedged = computeFeatures("The section above is about the report.", []);
    expect(hedged.markers.hedges).toBe(2);
    expect(hedged.hedgeSignalCount).toBe(0);
    expect(hedged.hits.hedgeSignal).toBeUndefined();

    const evaluativeText = "The critical path is critical.";
    const evaluative = computeFeatures(evaluativeText, []);
    expect(evaluative.markers.evaluative).toBe(1);
    expect(
      evaluative.hits.evaluative?.map((span) => evaluativeText.slice(span.start, span.end)),
    ).toEqual(["critical"]);
    expect(
      evaluativeText.slice(
        evaluative.hits.evaluative?.[0]?.start ?? 0,
        evaluative.hits.evaluative?.[0]?.end ?? 0,
      ),
    ).toBe("critical");

    expect(computeFeatures("The panel can't agree.", []).markers.contractions).toBe(1);
  });

  it("counts may/might/could once as hedge signal and never can", () => {
    const text = "The panel may decide, might revise, could wait and can proceed.";
    const features = computeFeatures(text, []);
    expect(features.hedgeSignalCount).toBe(3);
    expect(features.hedgeSentences).toBe(1);
    expect(features.markers.modalWeak).toBe(4);
    expect(features.hits.hedgeSignal?.map((span) => text.slice(span.start, span.end))).toEqual([
      "may",
      "might",
      "could",
    ]);
  });

  it("filters excluded hedges before the hit-span cap", () => {
    const text =
      "The section above and the table above and the note above and the figure above may apply.";
    const features = computeFeatures(text, []);
    expect(features.markers.hedges).toBe(4);
    expect(features.hedgeSignalCount).toBe(1);
    expect(features.hits.hedgeSignal?.map((span) => text.slice(span.start, span.end))).toEqual([
      "may",
    ]);
  });

  it("excludes Roman-numeral I labels but counts a genuine first-person I", () => {
    const roman = "Part I and Appendix I describe the method.";
    const romanFeatures = computeFeatures(roman, []);
    expect(romanFeatures.markers.firstPersonSingular).toBe(0);
    expect(romanFeatures.hits.firstPersonSingular).toBeUndefined();

    const personal = "I wrote the report.";
    const personalFeatures = computeFeatures(personal, []);
    expect(personalFeatures.markers.firstPersonSingular).toBe(1);
    expect(
      personalFeatures.hits.firstPersonSingular?.map((span) =>
        personal.slice(span.start, span.end),
      ),
    ).toEqual(["I"]);
  });

  it("filters sentence-initial connectives before the hit-span cap", () => {
    const text =
      "The report notes one point however the record is clear. " +
      "The report notes two points however the record is clear. " +
      "The report notes three points however the record is clear. " +
      "The report notes four points however the record is clear. " +
      "However the fifth point is clear.";
    const features = computeFeatures(text, []);
    expect(features.markers.connectiveContrastive).toBe(5);
    expect(features.hits.connectiveContrastive).toHaveLength(3);
    expect(features.connectiveOpeningSentences).toBe(1);
    const opening = features.hits.connectiveOpening ?? [];
    expect(opening.map((span) => text.slice(span.start, span.end))).toEqual(["However"]);
  });

  it("caps marker hit spans per class in document order", () => {
    const text = "The panel clearly clearly clearly clearly agrees.";
    const features = computeFeatures(text, []);
    expect(features.markers.boosters).toBe(4);
    expect(features.hits.boosters).toHaveLength(3);
  });

  it("constructs no regex inside token or sentence helpers", () => {
    const files = [
      "tokenise.ts",
      "markers.ts",
      "markerWords.ts",
      "markerPhrases.ts",
      "featureLexicons.ts",
      "featureScans.ts",
      "passive.ts",
      "features.ts",
    ];
    files.forEach((file) => {
      const source = readFileSync(
        resolve(process.cwd(), "src", "analysis", "tone", "measure", file),
        "utf8",
      );
      expect(source).not.toMatch(/new\s+RegExp\s*\(/);
      const regexLiteralLines = source
        .split("\n")
        .filter((line) => /=\s*\/.*\/[gimsuy]*;?\s*$/.test(line));
      regexLiteralLines.forEach((line) => {
        expect(line.startsWith("const "), `${file}: ${line}`).toBe(true);
      });
    });
  });
});
