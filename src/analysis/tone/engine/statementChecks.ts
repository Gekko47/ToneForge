/**
 * What a decision model says of single sentences the local checks could not settle: whether
 * a bare statement is the author's own judgement (TN-12), and whether two sentences make one
 * point with different certainty (TN-16).
 *
 * Code picks the sentences and words the findings. The model only answers yes or no.
 */
import { z } from "zod";
import type { TypedQuestion } from "../../../ai/providers/LlmProvider";
import { runPool } from "../../../shared/utils/boundedPool";
import { hashText } from "../../../shared/utils/text";
import type { DocumentStructure } from "../../structure/types";
import { TONE_MAX_CONCURRENCY, TONE_MAX_STATEMENT_PAIRS, TONE_MAX_STATEMENTS } from "../constants";
import type { ToneIssue } from "../contracts/issue";
import type { ModelEvidenceSpan } from "../contracts/observation";
import { possibleSwaps } from "../local/certainty";
import { opinionsIntroduced, possibleOpinions } from "../local/opinions";
import { DEFAULT_LOCAL_TONE } from "../local/settings";
import { voiceSentences, type SectionPurpose, type VoiceSentence } from "../local/voice";
import { callToneModel } from "../model/callModel";
import { shortened } from "../model/decisionReading";
import type { ProfileSegmentsOptions } from "../model/profileSegments";
import type { ToneSegment } from "../segment/segmenter";
import type { IssueContext } from "./issues";
import { plainIssue, type PlainWording } from "./markedParagraphs";

const QUESTIONS_VERSION = "statements-1";

const JUDGES = {
  judges:
    "Does this sentence state the writer's own judgement or conclusion, rather than an event, a record, a measurement or what somebody else said?",
} as const;
const SWAPS = {
  same: "Do the two statements give an answer to the same question about what happened or why?",
  surer: "Is one statement clearly more certain than the other about the same point?",
} as const;

/**
 * UNCALIBRATED. Of 26 invented sentences this finds 8 of the 12 opinions and none of the
 * facts. In a published report, professional duties scored up to 0.75.
 */
const JUDGES_AT_LEAST = 0.8;
/** UNCALIBRATED. Of 18 invented pairs, the 8 real ones scored 0.77 or more on both. */
const SWAPS_AT_LEAST = 0.75;
/** The most passages one finding quotes. */
const MOST_QUOTED = 4;
const FEWEST_WORDS = 5;

const BARE: PlainWording = {
  dimension: "T7",
  field: "evidenceFraming.attribution",
  observed: "none",
  usual: "systematic",
  headline: "Is this a fact or your opinion?",
  description:
    "It reads as your judgement, with no source and no words such as “in my opinion”. Elsewhere you introduce your opinions.",
  whyItMatters: "Fact and opinion should be easy to tell apart.",
  reviewPrompts: ["If it is your opinion, say so.", "If a record shows it, name the record."],
};
const SWAPPED: PlainWording = {
  dimension: "T8",
  field: "uncertaintyStyle.modality",
  observed: "frequent",
  usual: "rare",
  headline: "One point, held with different certainty",
  description: "Two sentences in this section seem to make the same point, one more surely.",
  whyItMatters: "The reader must know how sure you are.",
  reviewPrompts: ["Which of the two is your view?", "Has something between them changed it?"],
};

export interface StatementChecks {
  /** `marked` paragraphs are already questioned, and are not questioned twice. */
  readonly issues: (context: IssueContext, marked?: readonly ToneIssue[]) => ToneIssue[];
  /** Sentences left out by a limit, or with no usable answer. */
  readonly notRead: number;
}
export const NO_STATEMENTS: StatementChecks = { issues: () => [], notRead: 0 };

const Reply = z.record(z.string(), z.object({ noul: z.number().min(0).max(1) }));

async function ask<K extends string>(
  prompt: string,
  asked: Readonly<Record<K, string>>,
  reading: ProfileSegmentsOptions,
  signal: AbortSignal,
): Promise<Readonly<Record<K, number>> | undefined> {
  const names = Object.keys(asked) as K[];
  const key = [QUESTIONS_VERSION, reading.model, names.join(), prompt.length, hashText(prompt)];
  const cacheKey = key.join("|");
  const known = reading.cache?.get(cacheKey)?.likely;
  if (known !== undefined) return known as Record<K, number>;
  const questions = Object.fromEntries(
    names.map((name): [string, TypedQuestion] => [
      name,
      { type: "noul", instructions: asked[name] },
    ]),
  );
  try {
    const { text } = await callToneModel({ ...reading, signal }, { prompt, questions });
    const parsed = Reply.safeParse(JSON.parse(text));
    if (!parsed.success || names.some((name) => parsed.data[name] === undefined)) return undefined;
    const likely = Object.fromEntries(
      names.map((name) => [name, parsed.data[name]?.noul ?? 0]),
    ) as Record<K, number>;
    reading.cache?.set(cacheKey, { dimensions: [], likely });
    return likely;
  } catch (error) {
    if (signal.aborted) throw error;
    return undefined;
  }
}

/** Where a sentence sits in the passages this run may send. */
function placer(segments: readonly ToneSegment[]) {
  const parts = new Map<string, { segment: ToneSegment; part: ToneSegment["parts"][number] }[]>();
  segments.forEach((segment) =>
    segment.parts.forEach((part) => {
      parts.set(part.nodeId, [...(parts.get(part.nodeId) ?? []), { segment, part }]);
    }),
  );
  return ({ nodeId, start, raw }: VoiceSentence) => {
    const found = parts.get(nodeId)?.find(({ part }) => {
      const at = start - part.documentStart;
      return at >= 0 && at + raw.length <= part.segmentEnd - part.segmentStart;
    });
    if (found === undefined) return undefined;
    const at = found.part.segmentStart + start - found.part.documentStart;
    const { segmentId } = found.segment;
    const span: ModelEvidenceSpan = { segmentId, start: at, end: at + raw.length, excerpt: raw };
    return { segment: found.segment, span: shortened(span) };
  };
}

export async function readStatements(
  structure: DocumentStructure,
  purposes: readonly SectionPurpose[],
  segments: readonly ToneSegment[],
  reading: ProfileSegmentsOptions,
): Promise<StatementChecks> {
  if (reading.provider.answersQuestions !== true) return NO_STATEMENTS;
  if (reading.includeRawText !== true) {
    throw new Error("Tone checks require explicit consent to send document text");
  }
  const place = placer(segments);
  const sentences = voiceSentences(structure, purposes).filter(
    (sentence) => sentence.raw.split(/\s+/).length >= FEWEST_WORDS && place(sentence) !== undefined,
  );
  const bare = possibleOpinions(sentences, DEFAULT_LOCAL_TONE);
  const pairs = possibleSwaps(sentences);
  const judged: VoiceSentence[] = [];
  const swapped: (readonly [VoiceSentence, VoiceSentence])[] = [];
  const left =
    Math.max(0, bare.length - TONE_MAX_STATEMENTS) +
    Math.max(0, pairs.length - TONE_MAX_STATEMENT_PAIRS);
  let unread = 0;
  const tasks = [
    ...bare.slice(0, TONE_MAX_STATEMENTS).map((sentence) => async (signal: AbortSignal) => {
      const said = await ask(sentence.raw, JUDGES, reading, signal);
      if (said === undefined) unread += 1;
      else if (said.judges >= JUDGES_AT_LEAST) judged.push(sentence);
    }),
    ...pairs.slice(0, TONE_MAX_STATEMENT_PAIRS).map((pair) => async (signal: AbortSignal) => {
      const prompt = `STATEMENT 1:\n${pair[0].raw}\n\nSTATEMENT 2:\n${pair[1].raw}`;
      const said = await ask(prompt, SWAPS, reading, signal);
      if (said === undefined) unread += 1;
      else if (Math.min(said.same, said.surer) >= SWAPS_AT_LEAST) swapped.push(pair);
    }),
  ];
  try {
    await runPool(tasks, {
      concurrency: reading.concurrency ?? TONE_MAX_CONCURRENCY,
      ...(reading.signal === undefined ? {} : { signal: reading.signal }),
    });
  } catch (error) {
    if (reading.signal?.aborted !== true) throw error;
  }
  return {
    notRead: left + unread,
    issues: (context, marked = []) => [
      // Where most opinions stand bare, that is how the report is written and none stands out.
      ...(judged.length > opinionsIntroduced(sentences)
        ? []
        : bareIssues(judged.filter(notIn(marked, structure)), place, context)),
      ...swapIssues(swapped, place, context),
    ],
  };
}

/** These ask the author something, so they never head the list. */
function question(...given: Parameters<typeof plainIssue>): ToneIssue[] {
  const issue = plainIssue(...given);
  return issue === undefined ? [] : [{ ...issue, severity: "medium" }];
}

function notIn(marked: readonly ToneIssue[], { blocks }: DocumentStructure) {
  const at = marked.flatMap(({ evidence }) => evidence[0]?.documentStart ?? []);
  const told = new Set(
    blocks.flatMap(({ nodeId, documentStart, documentEnd }) =>
      at.some((start) => start >= documentStart && start < documentEnd) ? [nodeId] : [],
    ),
  );
  return ({ nodeId }: VoiceSentence): boolean => !told.has(nodeId);
}

type Place = ReturnType<typeof placer>;
const inOrder = (a: VoiceSentence, b: VoiceSentence): number => a.start - b.start;

/** One finding for a section, however many such sentences it holds. */
function bareIssues(
  judged: readonly VoiceSentence[],
  place: Place,
  context: IssueContext,
): ToneIssue[] {
  const sections = new Map<string, VoiceSentence[]>();
  [...judged].sort(inOrder).forEach((sentence) => {
    sections.set(sentence.sectionId, [...(sections.get(sentence.sectionId) ?? []), sentence]);
  });
  return [...sections.values()].flatMap((own) => {
    const placed = own.flatMap((sentence) => place(sentence) ?? []);
    const [first] = placed;
    if (first === undefined) return [];
    const count = own.length;
    const wording =
      count === 1
        ? BARE
        : { ...BARE, headline: `Are these ${count} statements facts or your opinion?` };
    const evidence = placed.slice(0, MOST_QUOTED).map(({ span }) => span);
    const about = own.map(({ raw }) => raw).join("|");
    return question("opinionAsFact", wording, first.segment, { evidence, about }, context);
  });
}

/** Each sentence is used once, so one loose sentence does not fill the list. */
function swapIssues(
  swapped: readonly (readonly [VoiceSentence, VoiceSentence])[],
  place: Place,
  context: IssueContext,
): ToneIssue[] {
  const used = new Set<VoiceSentence>();
  return [...swapped]
    .sort(([a], [b]) => inOrder(a, b))
    .flatMap(([one, other]) => {
      if (used.has(one) || used.has(other)) return [];
      const [from, to] = [place(one), place(other)];
      if (from === undefined || to === undefined) return [];
      const about = `${one.raw}|${other.raw}`;
      const evidence = [from.span, to.span];
      const [issue] = question(
        "certaintySwap",
        SWAPPED,
        from.segment,
        { evidence, about },
        context,
      );
      if (issue === undefined) return [];
      used.add(one).add(other);
      return issue;
    });
}
