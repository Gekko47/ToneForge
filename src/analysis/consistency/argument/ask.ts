/**
 * Asks the AI every comparison this part needs, a few at a time.
 *
 * Bounded: the number of comparisons, the size of each request, one second try for a reply
 * that was cut off. A comparison with no usable answer is counted and left open.
 */
import type { LlmProvider } from "../../../ai/providers/LlmProvider";
import { looksTruncated } from "../../../ai/providers/truncation";
import { runPool } from "../../../shared/utils/boundedPool";
import {
  createProviderCallScheduler,
  isScheduledProvider,
  withScheduledProvider,
} from "../../../shared/utils/providerCallScheduler";
import type { SessionCache } from "../../../shared/utils/sessionCache";
import { hashText } from "../../../shared/utils/text";
import { callProvider, isTransient, type CallSettings } from "../callProvider";
import { CONSISTENCY_DECISION_CONCURRENCY } from "../constants";
import {
  readRelations,
  RELATIONS_SYSTEM,
  RELATIONS_VERSION,
  relationsPrompt,
  type RelationTask,
} from "./relations";
import type { ReportSentence } from "./sentences";
import { readTypedRelation, typedRelationRequest } from "./typedRelations";

export const MAX_RELATION_TASKS = 240;
/** For a decision model, which answers one in about a third of a second. */
export const MAX_TYPED_TASKS = 4_000;
const TASKS_PER_CALL = 8;
const CHARS_PER_CALL = 9_000;
const OPTIONS_PER_TASK = 15;

export type RelationCache = SessionCache<string, readonly number[]>;

/** The options a task matched, or nothing when it has no usable answer. */
export type Answers = (taskId: string) => readonly number[] | undefined;

export interface AskOptions extends CallSettings {
  readonly provider: LlmProvider;
  readonly includeRawText: boolean;
  readonly model: string;
  readonly signal?: AbortSignal | undefined;
  readonly cache?: RelationCache | undefined;
}

export interface AskResult {
  readonly answers: Answers;
  /** The model that answered, as its reply named it, or as chosen when nothing was asked. */
  readonly answeredBy: string;
  /** Asked, with no usable answer. */
  readonly unanswered: number;
  /** Not asked, because the review reached its limit. */
  readonly skipped: number;
}

const sizeOf = ({ statement, options }: RelationTask): number =>
  statement.length + options.reduce((sum, option) => sum + option.length, 0);

function inCalls(tasks: readonly RelationTask[]): RelationTask[][] {
  const calls: RelationTask[][] = [];
  let size = 0;
  tasks.forEach((task) => {
    const current = calls.at(-1);
    if (
      current === undefined ||
      current.length >= TASKS_PER_CALL ||
      size + sizeOf(task) > CHARS_PER_CALL
    ) {
      calls.push([task]);
      size = sizeOf(task);
    } else {
      current.push(task);
      size += sizeOf(task);
    }
  });
  return calls;
}

export async function askRelations(
  tasks: readonly RelationTask[],
  options: AskOptions,
): Promise<AskResult> {
  const { cache, model } = options;
  const provider = isScheduledProvider(options.provider)
    ? options.provider
    : withScheduledProvider(
        options.provider,
        createProviderCallScheduler(CONSISTENCY_DECISION_CONCURRENCY),
      );
  const found = new Map<string, readonly number[]>();
  const keyOf = ({ relation, statement, options: words }: RelationTask): string =>
    hashText(JSON.stringify([RELATIONS_VERSION, provider.name, model, relation, statement, words]));
  const most = provider.answersQuestions === true ? MAX_TYPED_TASKS : MAX_RELATION_TASKS;
  const asked = tasks.slice(0, most);
  const fresh = asked.filter((task) => {
    const earlier = cache?.get(keyOf(task));
    if (earlier !== undefined) found.set(task.id, earlier);
    return earlier === undefined;
  });

  let answeredBy: string | undefined;
  const keep = (task: RelationTask, matches: readonly number[]): void => {
    found.set(task.id, matches);
    cache?.set(keyOf(task), matches);
  };
  const decide = async (task: RelationTask, signal: AbortSignal): Promise<void> => {
    try {
      const request = typedRelationRequest(task, { includeRawText: options.includeRawText });
      const response = await callProvider(provider, request, options, signal);
      answeredBy = response.model;
      const matches = readTypedRelation(response.text, task);
      if (matches !== undefined) keep(task, matches);
    } catch (error: unknown) {
      if (signal.aborted || !isTransient(error)) throw error;
    }
  };
  const call = async (
    batch: readonly RelationTask[],
    signal: AbortSignal,
    again: boolean,
  ): Promise<void> => {
    const prompt = relationsPrompt(batch, { includeRawText: options.includeRawText });
    try {
      const response = await callProvider(
        provider,
        { prompt, systemPrompt: RELATIONS_SYSTEM, temperature: 0, jsonObject: true },
        options,
        signal,
      );
      answeredBy = response.model;
      if (looksTruncated(response)) {
        if (!again || batch.length < 2) return;
        const half = Math.ceil(batch.length / 2);
        await call(batch.slice(0, half), signal, false);
        await call(batch.slice(half), signal, false);
        return;
      }
      readRelations(response.text, batch)?.forEach((matches, id) => {
        const task = batch.find((entry) => entry.id === id);
        if (task !== undefined) keep(task, matches);
      });
    } catch (error: unknown) {
      if (signal.aborted || !isTransient(error)) throw error;
    }
  };
  await runPool(
    provider.answersQuestions === true
      ? fresh.map((task) => (signal: AbortSignal) => decide(task, signal))
      : inCalls(fresh).map((batch) => (signal: AbortSignal) => call(batch, signal, true)),
    {
      concurrency: CONSISTENCY_DECISION_CONCURRENCY,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
  );
  return {
    answers: (id) => found.get(id),
    answeredBy: answeredBy ?? model,
    unanswered: asked.filter(({ id }) => !found.has(id)).length,
    skipped: tasks.length - asked.length,
  };
}

/** One sentence held against others, in as many tasks as the options need. */
export interface Comparison {
  readonly tasks: readonly RelationTask[];
  /** The options that matched, or nothing when none did and part has no answer. */
  matches(answers: Answers): ReportSentence[] | undefined;
}

export function compare(
  id: string,
  relation: RelationTask["relation"],
  statement: string,
  options: readonly ReportSentence[],
): Comparison {
  const parts = Array.from({ length: Math.ceil(options.length / OPTIONS_PER_TASK) }, (_, index) =>
    options.slice(index * OPTIONS_PER_TASK, (index + 1) * OPTIONS_PER_TASK),
  );
  return {
    tasks: parts.map((part, index) => ({
      id: `${id}.${index}`,
      relation,
      statement,
      options: part.map(({ inContext }) => inContext),
    })),
    matches: (answers) => {
      const read = parts.map((part, index) =>
        answers(`${id}.${index}`)?.flatMap((at) => part[at] ?? []),
      );
      const matched = read.flatMap((part) => part ?? []);
      return matched.length === 0 && read.includes(undefined) ? undefined : matched;
    },
  };
}
