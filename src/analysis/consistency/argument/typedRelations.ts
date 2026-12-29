/**
 * The same comparison put to a decision model, which writes no text.
 *
 * One request holds one statement and its options, with a yes-or-no question for each.
 */
import { z } from "zod";
import type { LlmRequest } from "../../../ai/providers/LlmProvider";
import { RELATIONS, type RelationTask } from "./relations";

/** UNCALIBRATED: an option at least this likely stands in the relation. */
const MATCHES = 0.5;
/** UNCALIBRATED: asked of many more pairs, so it must be surer. */
const CLASHES = 0.65;

const nameOf = (index: number): string => `o${index + 1}`;

export function typedRelationRequest(
  { relation, statement, options }: RelationTask,
  opts: { includeRawText: boolean },
): Pick<LlmRequest, "prompt" | "questions"> {
  if (opts.includeRawText !== true) {
    throw new Error("typedRelationRequest requires explicit consent to send document text");
  }
  const { means } = RELATIONS[relation];
  return {
    prompt: [
      "STATEMENT:",
      statement,
      "",
      "OPTIONS:",
      ...options.map((text, index) => `${index + 1}. ${text}`),
    ].join("\n"),
    questions: Object.fromEntries(
      options.map((_text, index) => [
        nameOf(index),
        { type: "noul" as const, instructions: `${means} Is this so of option ${index + 1}?` },
      ]),
    ),
  };
}

const Answer = z.object({ noul: z.number().min(0).max(1) });

/** The options that match, from 0. Nothing when any answer is missing. */
export function readTypedRelation(
  text: string,
  { options, relation }: RelationTask,
): readonly number[] | undefined {
  let answers: Record<string, unknown> | undefined;
  try {
    answers = z.record(z.string(), z.unknown()).safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
  const likely = options.map((_text, index) => Answer.safeParse(answers?.[nameOf(index)]).data);
  if (likely.some((entry) => entry === undefined)) return undefined;
  const atLeast = relation === "clashes" ? CLASHES : MATCHES;
  return likely.flatMap((entry, index) =>
    entry !== undefined && entry.noul >= atLeast ? [index] : [],
  );
}
