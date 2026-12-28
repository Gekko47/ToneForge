/**
 * Runs the argument checks on an invented report, with a judge that knows the true pairs.
 *
 * It measures the code: which sentences are put side by side, and what is made of the
 * answer. It says nothing of how well a real model judges them.
 */
import type { LlmProvider } from "../../src/ai/providers/LlmProvider";
import { buildExtractionBatches } from "../../src/analysis/consistency/extraction";
import { reviewArgument } from "../../src/analysis/consistency/argument/reviewArgument";
import type { Relation } from "../../src/analysis/consistency/argument/relations";
import type { ExpertReportClaim } from "../../src/analysis/consistency/contracts/claim";
import type { NoteWithSentence } from "../../src/analysis/consistency/contracts/request";

/** Words from the statement and from the option that stand in the relation. */
export type TruePair = readonly [relation: Relation, statement: string, option: string];

interface SentTask {
  readonly id: string;
  readonly relation: Relation;
  readonly statement: string;
  readonly options: readonly { readonly number: number; readonly text: string }[];
}

export const sentTasks = (prompt: string): SentTask[] =>
  JSON.parse(/DATA\n(.*)\nEND DATA/s.exec(prompt)?.[1] ?? "[]") as SentTask[];

const EITHER_WAY: ReadonlySet<Relation> = new Set(["same", "denies", "changes", "version"]);

export function judge(pairs: readonly TruePair[]) {
  const prompts: string[] = [];
  const holds = (task: SentTask, option: string): boolean =>
    pairs.some(
      ([relation, a, b]) =>
        relation === task.relation &&
        ((task.statement.includes(a) && option.includes(b)) ||
          (EITHER_WAY.has(relation) && task.statement.includes(b) && option.includes(a))),
    );
  const provider: LlmProvider = {
    name: "judge",
    complete: (request) => {
      prompts.push(request.prompt);
      const results = sentTasks(request.prompt).map((task) => ({
        id: task.id,
        matches: task.options.filter(({ text }) => holds(task, text)).map(({ number }) => number),
      }));
      return Promise.resolve({ text: JSON.stringify({ results }), model: "judge-1" });
    },
  };
  return { provider, prompts };
}

export interface JudgedOptions {
  readonly complete?: boolean;
  readonly provider?: LlmProvider;
  readonly notes?: readonly NoteWithSentence[];
}

/** A line starting with "~" is one the model called the expert's opinion. */
export async function argumentOf(
  lines: readonly string[],
  pairs: readonly TruePair[] = [],
  { complete = true, provider, notes = [] }: JudgedOptions = {},
) {
  const text = lines.map((line) => line.replace(/^~/, "")).join("\n\n");
  const batches = buildExtractionBatches({ revision: "r1", text, sections: [] });
  const claims = lines
    .filter((line) => line.startsWith("~"))
    .map((line): ExpertReportClaim => {
      const words = line.slice(1);
      const startOffset = text.indexOf(words);
      const paragraph = batches
        .flatMap(({ paragraphs }) => paragraphs)
        .find((entry) => entry.startOffset <= startOffset && entry.endOffset > startOffset);
      return {
        claimClass: "EXPERT_OPINION",
        adoptionStatus: "author_opinion",
        speaker: { id: "expert", name: "expert" },
        evidence: {
          paragraphId: paragraph?.paragraphId ?? "",
          startOffset,
          endOffset: startOffset + words.length,
        },
      } as unknown as ExpertReportClaim;
    });
  return reviewArgument(
    { batches, claims, questions: [], notes, complete },
    { provider: provider ?? judge(pairs).provider, includeRawText: true, model: "judge-1" },
  );
}
