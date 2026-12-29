/** What every check here is given, and what it returns. */
import type { ArgumentFinding } from "../contracts/argument";
import type { NoteWithSentence } from "../contracts/request";
import type { Answers } from "./ask";
import type { FindRelated } from "./related";
import type { RelationTask } from "./relations";
import type { ReportSentence } from "./sentences";
import { hashText } from "../../../shared/utils/text";

export interface ArgumentInput {
  readonly sentences: readonly ReportSentence[];
  readonly related: FindRelated;
  /** What the model says the expert was asked, by where it is. */
  readonly questions: readonly { readonly start: number; readonly end: number }[];
  readonly notes: readonly NoteWithSentence[];
  /**
   * False when a section was not read. Then nothing is reported as missing, because it
   * may be in the part that was not read.
   */
  readonly complete: boolean;
  /** A decision model answers, so many more comparisons cost little time or money. */
  readonly asksFreely: boolean;
}

/** The most sentences one check follows. */
export const mostFollowed = ({ asksFreely }: Pick<ArgumentInput, "asksFreely">): number =>
  asksFreely ? 2_000 : 60;

export interface ArgumentCheckPlan<T = readonly ArgumentFinding[]> {
  readonly tasks: readonly RelationTask[];
  /** Sentences left out because the check reached its own limit. */
  readonly skipped?: number;
  read(answers: Answers): T;
}

/**
 * One contradiction shown once: of the findings of one kind read from the words that share a
 * sentence, only the earliest pair is kept.
 */
export function onceEach(findings: readonly ArgumentFinding[]): ArgumentFinding[] {
  const starts = ({ places }: ArgumentFinding): number[] =>
    places.map(({ start }) => start).sort((a, b) => a - b);
  const earliest = [...findings].sort((a, b) => {
    const [[first = 0, second = 0], [third = 0, fourth = 0]] = [starts(a), starts(b)];
    return first - third || second - fourth;
  });
  const shown = new Set<string>();
  const dropped = new Set<ArgumentFinding>();
  earliest.forEach((finding) => {
    if (finding.readFrom !== "words") return;
    const keys = starts(finding).map((start) => `${finding.headline}|${start}`);
    if (keys.some((key) => shown.has(key))) dropped.add(finding);
    else keys.forEach((key) => shown.add(key));
  });
  return findings.filter((finding) => !dropped.has(finding));
}

/** Stable while the words stay the same, so a decision outlives a re-check. */
export const findingKey = (check: string, ...texts: string[]): string =>
  `argument-${check}-${hashText(texts.join("\n"))}`;
