/** Tone read by a decision model: what is sent, and what is made of the answers. */
import { describe, expect, it } from "vitest";
import {
  ownSentences,
  ownWords,
  profileQuestions,
  readCheck,
  readProfileAnswers,
  shortened,
} from "../../../../../src/analysis/tone/model/decisionReading";
import {
  markQuestions,
  paragraphsOf,
  readMarks,
} from "../../../../../src/analysis/tone/model/paragraphMarks";
import type { ToneSegment } from "../../../../../src/analysis/tone/segment/segmenter";
import { toneSegment } from "./scripted";

const TEXT = 'I saw it. He said "it was a disgrace" to me.\nThe wall is sound';
const quote = { start: TEXT.indexOf('"'), end: TEXT.lastIndexOf('"') + 1 };
const passage: ToneSegment = { ...toneSegment("s1", TEXT), maskedRanges: [quote] };
const choice = (label: string, likely = 0.9) => ({
  type: "choice",
  choice: label,
  probabilities: { [label]: likely },
});

describe("what is sent", () => {
  it("leaves out another person's words", () => {
    expect(ownWords(passage)).toBe("I saw it. He said [quotation] to me.\nThe wall is sound");
  });

  it("asks about conclusions only where there are some", () => {
    const asked = (sectionFunction: string) =>
      Object.keys(profileQuestions({ sectionFunction, classifySection: false })).some((key) =>
        key.startsWith("T16"),
      );
    expect(asked("conclusions")).toBe(true);
    expect(asked("background")).toBe(false);
  });
});

describe("the sentences a finding may quote", () => {
  it("are the author's own, and never run across a paragraph", () => {
    const own = ownSentences(passage);
    expect(own.map(({ excerpt }) => excerpt)).toEqual(["I saw it.", "The wall is sound"]);
    own.forEach(({ start, end, excerpt }) => expect(TEXT.slice(start, end)).toBe(excerpt));
  });

  it("end at a footnote mark, which stays with its own sentence", () => {
    const noted = toneSegment("s3", "It took eleven weeks.\u0002 The cost rose.");
    expect(ownSentences(noted).map(({ excerpt }) => excerpt)).toEqual([
      "It took eleven weeks.\u0002",
      "The cost rose.",
    ]);
  });

  it("are cut to the length a finding may hold, and still match the text", () => {
    const long = toneSegment("s2", `${"word ".repeat(60)}end.`);
    const [span] = ownSentences(long).map(shortened);
    expect(span?.excerpt).toHaveLength(160);
    expect(long.text.slice(span?.start, span?.end)).toBe(span?.excerpt);
  });
});

describe("what is made of the answers", () => {
  const read = (answers: object) => readProfileAnswers(JSON.stringify(answers), passage);

  it("keeps a likely label, and leaves out doubtful, unknown and undecided ones", () => {
    expect(read({ T5_strength: choice("categorical") })?.dimensions).toMatchObject([
      { dimension: "T5", confidence: "high" },
    ]);
    expect(read({ T5_strength: choice("categorical", 0.7) })?.dimensions[0]?.confidence).toBe(
      "moderate",
    );
    expect(read({ T5_strength: choice("categorical", 0.4) })).toBeUndefined();
    expect(read({ T5_strength: choice("made_up") })).toBeUndefined();
    expect(read({ T5_strength: choice("cannot_tell") })).toBeUndefined();
    expect(readProfileAnswers("Sorry.", passage)).toBeUndefined();
  });

  it("drops a difference the model does not see when asked the other way round", () => {
    const check = (noul: number, verdict: string, likely = 0.9) =>
      readCheck(
        JSON.stringify({ reads: { type: "noul", noul }, verdict: choice(verdict, likely) }),
        passage,
      )?.verdict;
    expect(check(0.9, "confirmed")).toBe("confirmed");
    expect(check(0.2, "confirmed")).toBe("dismiss");
    expect(check(0.9, "confirmed", 0.4)).toBe("downgrade");
    expect(check(0.9, "made_up")).toBeUndefined();
  });

  it("quotes the sentence the model points to", () => {
    const answer = readCheck(
      JSON.stringify({
        reads: { type: "noul", noul: 0.9 },
        verdict: choice("confirmed"),
        where: choice("s2"),
      }),
      passage,
    );
    expect(answer?.evidence?.excerpt).toBe("The wall is sound");
  });
});

describe("the questions about one paragraph", () => {
  it("skip a paragraph with too few of the author's words", () => {
    const text =
      "Too short to judge.\nThis one has quite enough words in it for the question to be a fair one.";
    const at = text.indexOf("\n") + 1;
    const parts = [
      { segmentStart: 0, segmentEnd: at - 1 },
      { segmentStart: at, segmentEnd: text.length },
    ] as unknown as ToneSegment["parts"];
    const segment = { ...toneSegment("s3", text), parts };
    expect(paragraphsOf(segment, (range) => ownWords(segment, range))).toMatchObject([
      { start: at, end: text.length },
    ]);
  });

  it("need every answer", () => {
    const names = Object.keys(markQuestions());
    const all = Object.fromEntries(names.map((name) => [name, { type: "noul", noul: 0.5 }]));
    expect(readMarks(JSON.stringify(all))).toMatchObject({ calm: 0.5 });
    expect(readMarks(JSON.stringify({ ...all, calm: undefined }))).toBeUndefined();
    expect(readMarks("Sorry.")).toBeUndefined();
  });
});
