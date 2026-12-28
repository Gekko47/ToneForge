/**
 * Yes-or-no questions a decision model answers about one paragraph.
 *
 * Each names a way of writing that stands out in an expert report whatever the section.
 * A single odd paragraph is lost when its whole passage is given one label, so these are
 * asked of every paragraph alone.
 */
import { z } from "zod";
import type { TypedQuestion } from "../../../ai/providers/LlmProvider";
import type { ToneSegment } from "../segment/segmenter";

export const MARK_QUESTIONS = {
  overclaimed:
    "Does the writer claim complete certainty, saying that no doubt, no other view or no other explanation is possible?",
  chatty: "Is this written the way people chat, with slang, jokes or remarks to the reader?",
  heated: "Does the writer sound angry, scornful, mocking or indignant?",
  personal:
    "Does the writer criticise a person's honesty, motives or competence rather than their evidence or method?",
} as const;
export type MarkKind = keyof typeof MARK_QUESTIONS;
export const MARK_KINDS = Object.keys(MARK_QUESTIONS) as readonly MarkKind[];

/** The same matter asked the other way round, as the second check. */
const CALM = "Is this written as a calm and careful expert would write it?";

/** How likely each answer is "yes" for one paragraph, by its place in the passage. */
export interface ParagraphMarks {
  readonly start: number;
  readonly end: number;
  readonly likely: Readonly<Record<MarkKind, number>>;
  /** How likely it is that a calm and careful expert would write it so. */
  readonly calm: number;
}

/** Fewer of the author's own words than this say too little about how it is written. */
const FEWEST_WORDS = 12;

/** The passage's paragraphs with enough of the author's own words to judge. */
export function paragraphsOf(
  segment: ToneSegment,
  ownWords: (range: { start: number; end: number }) => string,
): { start: number; end: number; text: string }[] {
  return segment.parts.flatMap(({ segmentStart: start, segmentEnd: end }) => {
    const text = ownWords({ start, end });
    const words = text.replaceAll("[quotation]", " ").split(/\s+/).filter(Boolean).length;
    return words < FEWEST_WORDS ? [] : [{ start, end, text }];
  });
}

export function markQuestions(): Readonly<Record<string, TypedQuestion>> {
  return Object.fromEntries(
    [
      ...MARK_KINDS.map((kind) => [kind, MARK_QUESTIONS[kind]] as const),
      ["calm", CALM] as const,
    ].map(([name, instructions]) => [name, { type: "noul" as const, instructions }]),
  );
}

const Answer = z.object({ noul: z.number().min(0).max(1) });
const Answers = z.object({
  overclaimed: Answer,
  chatty: Answer,
  heated: Answer,
  personal: Answer,
  calm: Answer,
} satisfies Record<MarkKind | "calm", typeof Answer>);

/** Nothing when any answer is missing, so the passage counts as not read. */
export function readMarks(text: string): Pick<ParagraphMarks, "likely" | "calm"> | undefined {
  try {
    const parsed = Answers.safeParse(JSON.parse(text));
    if (!parsed.success) return undefined;
    const { overclaimed, chatty, heated, personal } = parsed.data;
    return {
      likely: {
        overclaimed: overclaimed.noul,
        chatty: chatty.noul,
        heated: heated.noul,
        personal: personal.noul,
      },
      calm: parsed.data.calm.noul,
    };
  } catch {
    return undefined;
  }
}
