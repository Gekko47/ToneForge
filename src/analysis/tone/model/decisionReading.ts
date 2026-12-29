/**
 * Reads tone with a decision model, which answers set questions and writes no text.
 *
 * One request holds one passage and every question about it. The answers are the same
 * labels a general model gives, each with how likely it is. Another person's quoted words
 * are left out of the text sent, so they are never taken for the author's.
 */
import { z } from "zod";
import type { TypedQuestion } from "../../../ai/providers/LlmProvider";
import type { SectionFunction } from "../../structure/types";
import type { DepartureCandidate } from "../compare/departures";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ConfidenceLabel, ModelEvidenceSpan } from "../contracts/observation";
import type { ObservedValue } from "../contracts/observedFields";
import { DIMENSION_NAMES, valueWords } from "../presentation/labels";
import type { ToneSegment } from "../segment/segmenter";
import type { Adjudication } from "./adjudicate";
import { LABEL_MEANINGS } from "./labelMeanings";
import type { SegmentContext } from "./prompts";
import type { ModelDimension, ModelSegment } from "./responseSchema";
import { SECTION_PURPOSES } from "./sectionPurposes";
import { CONCLUSION_SECTION_FUNCTIONS, MODEL_VOCABULARY } from "./vocabulary";

/** Change when a question or its meaning changes, so old answers are not reused. */
export const TONE_QUESTIONS_VERSION = "questions-2";

/** UNCALIBRATED: a label less likely than this is not an answer. */
const LEAST_LIKELY = 0.6;
/** UNCALIBRATED: a label at least this likely is a confident one. */
const CONFIDENT = 0.8;

const NEITHER = "cannot_tell";
const Probability = z.number().min(0).max(1);
const YesNoSchema = z.object({ type: z.literal("noul"), noul: Probability });
const ChoiceSchema = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  probabilities: z.record(z.string(), Probability).nullish(),
  confidence: Probability.nullish(),
});

type Questions = Record<string, TypedQuestion>;

/** The words of the passage that are the author's own. */
export function ownWords(
  { text, maskedRanges }: ToneSegment,
  within = { start: 0, end: text.length },
): string {
  return maskedRanges
    .filter(({ start, end }) => start < within.end && end > within.start)
    .sort((a, b) => b.start - a.start)
    .reduce(
      (kept, range) => {
        const start = Math.max(0, range.start - within.start);
        return `${kept.slice(0, start)}[quotation]${kept.slice(range.end - within.start)}`;
      },
      text.slice(within.start, within.end),
    );
}

function answersOf(text: string): Record<string, unknown> {
  try {
    return z.record(z.string(), z.unknown()).safeParse(JSON.parse(text)).data ?? {};
  } catch {
    return {};
  }
}

/** The chosen label and how likely it is, or nothing when no label is likely enough. */
function chosen(raw: unknown, atLeast = LEAST_LIKELY): { label: string; likely: number } | null {
  const parsed = ChoiceSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { choice, probabilities, confidence } = parsed.data;
  const likely = probabilities?.[choice] ?? confidence ?? 0;
  return choice === NEITHER || likely < atLeast ? null : { label: choice, likely };
}

function choice(instructions: string, criteria: Readonly<Record<string, string>>): TypedQuestion {
  return { type: "choice", instructions, criteria };
}

export function profileQuestions(context: SegmentContext): Questions {
  const questions: Questions = {};
  Object.entries(MODEL_VOCABULARY).forEach(([dimension, fields]) => {
    if (dimension === "T16" && !CONCLUSION_SECTION_FUNCTIONS.has(context.sectionFunction)) return;
    fields?.forEach(({ key }) => {
      const meaning = LABEL_MEANINGS[dimension as ToneDimensionId]?.[key];
      if (meaning === undefined) return;
      questions[`${dimension}_${key}`] = choice(
        `Judge how this passage of a professional report is written, not what it is about: ${meaning.asks}.`,
        { ...meaning.labels, [NEITHER]: "the passage does not show it" },
      );
    });
  });
  if (context.classifySection) {
    questions["purpose"] = choice("What is this part of the report for?", SECTION_PURPOSES);
  }
  return questions;
}

/** Never across a line break, because a passage holds one paragraph to a line. */
const SENTENCE =
  /[^.!?\n]+(?:[.!?](?![”"’)\]\p{Cc}]*\s+[A-Z“"[(])[^.!?\n]*)*[.!?]*(?:[”"’)\]]|(?!\n)\p{Cc})*/gu;
/** The most sentences one question offers as its answers. */
const MOST_SENTENCES = 20;

/** The author's own sentences, each with its exact place in the passage. */
export function ownSentences(segment: ToneSegment): ModelEvidenceSpan[] {
  return [...segment.text.matchAll(SENTENCE)].flatMap((match) => {
    const excerpt = match[0].trim();
    const start = match.index + match[0].indexOf(excerpt);
    const end = start + excerpt.length;
    const quoted = segment.maskedRanges.some((range) => start < range.end && range.start < end);
    return excerpt === "" || quoted ? [] : [{ segmentId: segment.segmentId, start, end, excerpt }];
  });
}

/** A quotation no longer than a finding may hold. */
export const shortened = (span: ModelEvidenceSpan): ModelEvidenceSpan => {
  const excerpt = span.excerpt.slice(0, 160);
  return { ...span, excerpt, end: span.start + excerpt.length };
};

/** What one reply says of a passage, or nothing when it holds no usable answer. */
export function readProfileAnswers(text: string, segment: ToneSegment): ModelSegment | undefined {
  const answers = answersOf(text);
  const [first] = ownSentences(segment);
  const dimensions = Object.entries(MODEL_VOCABULARY).flatMap(([id, fields]): ModelDimension[] => {
    const found = (fields ?? []).flatMap((entry) => {
      const answer = chosen(answers[`${id}_${entry.key}`]);
      if (answer === null) return [];
      const known =
        entry.values === "boolean"
          ? answer.label === "true" || answer.label === "false"
          : entry.values.includes(answer.label);
      if (!known) return [];
      const value: ObservedValue["value"] =
        entry.values === "boolean" ? answer.label === "true" : answer.label;
      return [{ value: { field: entry.field, value }, likely: answer.likely }];
    });
    if (found.length === 0) return [];
    const confidence: ConfidenceLabel = found.every(({ likely }) => likely >= CONFIDENT)
      ? "high"
      : "moderate";
    return [
      {
        dimension: id as ToneDimensionId,
        values: found.map(({ value }) => value),
        confidence,
        // Which sentence shows it is asked only of a passage that turns out to differ.
        evidence: first === undefined ? [] : [shortened(first)],
      },
    ];
  });
  if (dimensions.length === 0) return undefined;
  const purpose = chosen(answers["purpose"], 0.5);
  return purpose === null
    ? { dimensions }
    : { dimensions, sectionFunction: purpose.label as SectionFunction };
}

const VERDICTS = {
  confirmed: "a reader would notice the difference, and nothing explains it",
  downgrade: "the difference is real but slight, or partly explained",
  dismiss:
    "there is no real difference, or a quotation, an instruction or the job this section does explains it",
} as const;

/** Whether a difference stands, and which sentence shows it best. */
export function checkRequest(
  candidate: DepartureCandidate,
  segment: ToneSegment,
): { readonly prompt: string; readonly questions: Questions } {
  const topic = DIMENSION_NAMES[candidate.dimension].toLowerCase();
  const reads = valueWords(candidate.observed);
  const usual = valueWords(candidate.baseline.value);
  const sentences = ownSentences(segment).slice(0, MOST_SENTENCES);
  return {
    prompt: ownWords(segment),
    questions: {
      reads: {
        type: "noul",
        instructions: `Judge only how this passage of a professional report is written. On ${topic}, does it read as "${reads}" rather than "${usual}"?`,
      },
      verdict: choice(
        `The rest of the report reads as "${usual}" on ${topic}. This passage, from a section whose purpose is ${candidate.sectionFunction.replace(/_/g, " ")}, reads as "${reads}". Does that matter?`,
        VERDICTS,
      ),
      ...(sentences.length < 2
        ? {}
        : {
            where: choice(
              `Which sentence shows most clearly that the passage reads as "${reads}" on ${topic}?`,
              Object.fromEntries(
                sentences.map(({ excerpt }, index) => [`s${index + 1}`, excerpt.slice(0, 160)]),
              ),
            ),
          }),
    },
  };
}

export function readCheck(text: string, segment: ToneSegment): Adjudication | undefined {
  const answers = answersOf(text);
  const reads = YesNoSchema.safeParse(answers["reads"]);
  const verdict = chosen(answers["verdict"], 0);
  if (!reads.success || verdict === null || !(verdict.label in VERDICTS)) return undefined;
  const at = Number(/^s(\d+)$/.exec(chosen(answers["where"], 0)?.label ?? "")?.[1] ?? 0) - 1;
  const span = ownSentences(segment)[at];
  const label = verdict.label as Adjudication["verdict"];
  return {
    // Asked the other way round, the model no longer sees the difference.
    verdict:
      reads.data.noul < LEAST_LIKELY
        ? "dismiss"
        : label === "confirmed" && verdict.likely < LEAST_LIKELY
          ? "downgrade"
          : label,
    ...(span === undefined ? {} : { evidence: shortened(span) }),
  };
}
