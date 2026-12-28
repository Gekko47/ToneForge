/**
 * The segment profiling prompt (Batch 37 / W4.5).
 *
 * The consent gate is the first statement and throws before a prompt string
 * exists. Segment text is sent exactly, as JSON string values, so nothing in a
 * document can close the data block and be read as an instruction.
 */
import { DOCUMENT_DATA_RULE, documentData } from "../../../shared/utils/documentData";
import { TONE_MAX_QUOTE_CHARS, TONE_MAX_QUOTES_PER_SEGMENT } from "../constants";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ToneBatch } from "../segment/batcher";
import type { MODEL_VOCABULARY } from "./vocabulary";
import { LABEL_MEANINGS } from "./labelMeanings";
import { MODEL_SECTION_FUNCTIONS } from "./vocabulary";

/** Prompt version. Bump whenever the output contract or a label's meaning changes. */
export const TONE_PROMPT_VERSION = 3;

export interface SegmentContext {
  readonly sectionFunction: string;
  /** Ask the model to name the section's purpose. */
  readonly classifySection: boolean;
}

export interface ProfilePromptInput {
  readonly batch: ToneBatch;
  readonly context: (segmentId: string) => SegmentContext;
  readonly vocabulary: typeof MODEL_VOCABULARY;
  readonly includeRawText: boolean;
}

export interface ProfilePrompt {
  readonly systemPrompt: string;
  readonly prompt: string;
}

function describeVocabulary(vocabulary: typeof MODEL_VOCABULARY): string {
  return Object.entries(vocabulary)
    .map(([dimension, fields]) => {
      const meanings = LABEL_MEANINGS[dimension as ToneDimensionId];
      const lines = (fields ?? []).map((entry) => {
        const values = entry.values === "boolean" ? ["true", "false"] : entry.values;
        const meaning = meanings?.[entry.key];
        const labels = values.map((value) => `${value} (${meaning?.labels[value] ?? value})`);
        const limit = entry.max === undefined ? "" : `, list of up to ${entry.max}`;
        return `  ${entry.key}${limit}: ${meaning?.asks ?? entry.key}. ${labels.join(" | ")}`;
      });
      return [dimension, ...lines].join("\n");
    })
    .join("\n");
}

function systemPrompt(vocabulary: typeof MODEL_VOCABULARY): string {
  return [
    "You classify how passages of a professional document are written. Do not rewrite,",
    "correct, summarise or comment on them. Answer for every passage, however it is written.",
    'Answer only from these vocabularies. Any value may be "unknown"; omit what you cannot tell.',
    "Each answer is followed by its meaning in brackets. Give the answer alone.",
    describeVocabulary(vocabulary),
    "Answer T16 only for summary, conclusion and recommendation sections.",
    "For each dimension give your answer to every question listed under it, each under the",
    'question\'s own name, such as "stance" or "strength". An entry with no answer is worthless.',
    'Beside the answers add "c", how sure you are of them: low|moderate|high, and "q": at most',
    `${TONE_MAX_QUOTES_PER_SEGMENT} quote of at most ${TONE_MAX_QUOTE_CHARS} characters, copied verbatim from the passage.`,
    'Never quote from a range listed under "quoted": it is another party\'s wording.',
    `When "classify" is true also give "fn": ${MODEL_SECTION_FUNCTIONS.join("|")}.`,
    DOCUMENT_DATA_RULE,
    "Respond with only compact JSON, on one line. One segment with its first dimensions looks like this:",
    '{"segments":[{"id":"s1","fn":"analysis","d":{"T1":{"stance":["analytical"],"c":"high","q":["..."]},"T4":{"primary":"expert","c":"high","q":["..."]},"T5":{"strength":"qualified","ordering":"evidence-first","directness":"measured","c":"moderate","q":["..."]}}}]}',
  ].join("\n");
}

export function buildProfilePrompt(input: ProfilePromptInput): ProfilePrompt {
  if (input.includeRawText !== true) {
    throw new Error("Tone profiling requires explicit consent to send document text");
  }
  const data = input.batch.segments.map((segment, index) => {
    const context = input.context(segment.segmentId);
    return {
      id: `s${index + 1}`,
      section: context.sectionFunction,
      classify: context.classifySection,
      quoted: segment.maskedRanges.map((range) => [range.start, range.end]),
      text: segment.text,
    };
  });
  return {
    systemPrompt: systemPrompt(input.vocabulary),
    prompt: [
      documentData(data),
      `Give ${data.length} segment${data.length === 1 ? "" : "s"}: ${data.map(({ id }) => id).join(", ")}.`,
    ].join("\n"),
  };
}
