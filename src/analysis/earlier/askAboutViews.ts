/**
 * Asks a decision model about the opinions whose words alone do not show whether the view
 * has changed (SB-22). Optional: the comparison on this computer stands without it.
 *
 * Only opinions are sent, two at a time. The model says whether they differ; the author is
 * shown both, and asked whether the change is explained.
 */
import { z } from "zod";
import type { LlmProvider, TypedQuestion } from "../../ai/providers/LlmProvider";
import { runPool } from "../../shared/utils/boundedPool";
import { callProvider, isTransient, type CallSettings } from "../consistency/callProvider";
import type {
  EarlierComparison,
  EarlierPlace,
  ReportChange,
  UnsettledView,
} from "./compareReports";

const QUESTIONS = {
  same: "Do the two passages give the writer's opinion on the same question?",
  changed:
    "Has the writer's opinion changed between the two passages, so that both could not be held at once?",
  agree: "Do the two passages say the same thing in different words?",
} as const;
type Asked = keyof typeof QUESTIONS;
const NAMES = Object.keys(QUESTIONS) as Asked[];
const TYPED = Object.fromEntries(
  NAMES.map((name): [string, TypedQuestion] => [
    name,
    { type: "noul", instructions: QUESTIONS[name] },
  ]),
);

/**
 * UNCALIBRATED. Of 24 invented pairs this finds 9 of the 10 changed opinions, and calls none
 * of the 10 reworded or 4 unrelated ones changed.
 */
const LIKELY = 0.7;
const CHANGED_AT_LEAST = 0.5;
const AGREE_AT_MOST = 0.1;

export const MOST_VIEW_PAIRS = 400;
const AT_ONCE = 6;

export interface ViewsAsked {
  /** Opinions that seem to have changed, and which their words did not show. */
  readonly changes: readonly ReportChange[];
  /** Changes listed before that turn out to be the same opinion in other words. */
  readonly settled: ReadonlySet<string>;
  /** Pairs left out by the limit, or with no usable answer. */
  readonly notRead: number;
}

export interface AskAboutViews extends CallSettings {
  readonly provider: LlmProvider;
  /** The author allowed this feature, and pressed Send for this comparison. */
  readonly includeRawText: boolean;
  readonly signal?: AbortSignal | undefined;
}

const Reply = z.object({
  same: z.object({ noul: z.number().min(0).max(1) }),
  changed: z.object({ noul: z.number().min(0).max(1) }),
  agree: z.object({ noul: z.number().min(0).max(1) }),
});
type Verdict = "agrees" | "changed" | "neither";

function verdictOf(text: string): Verdict | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = Reply.safeParse(raw);
  if (!parsed.success) return undefined;
  const { same, changed, agree } = parsed.data;
  if (same.noul < LIKELY) return "neither";
  if (agree.noul >= LIKELY) return "agrees";
  return changed.noul >= CHANGED_AT_LEAST && agree.noul <= AGREE_AT_MOST ? "changed" : "neither";
}

/** The opinions that Send would take from the two reports, for the line beside it. */
export function viewsToSend({ unsettled }: Pick<EarlierComparison, "unsettled">): number {
  return new Set(
    unsettled.flatMap(({ before, now }) => [
      `before|${before.text}`,
      ...now.map(({ text }) => `now|${text}`),
    ]),
  ).size;
}

export async function askAboutViews(
  unsettled: readonly UnsettledView[],
  options: AskAboutViews,
): Promise<ViewsAsked> {
  if (options.includeRawText !== true) {
    throw new Error("Comparing opinions with AI requires explicit consent to send them");
  }
  if (options.provider.answersQuestions !== true) {
    throw new Error("Comparing opinions needs a model made for yes-or-no questions");
  }
  // The nearest first for every opinion, so a limit leaves out only the least likely.
  const pairs = unsettled
    .flatMap((view, index) => view.now.map((now, rank) => ({ view, index, now, rank })))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
  const asked = pairs.slice(0, MOST_VIEW_PAIRS);
  const verdicts = new Map<
    UnsettledView,
    { verdict: Verdict; now: EarlierPlace; rank: number }[]
  >();
  let unread = 0;
  await runPool(
    asked.map(({ view, now, rank }) => async (signal: AbortSignal) => {
      const prompt = `EARLIER REPORT:\n${view.before.text}\n\nTHIS REPORT:\n${now.text}`;
      let verdict: Verdict | undefined;
      try {
        const request = { prompt, questions: TYPED, temperature: 0, jsonObject: true };
        verdict = verdictOf((await callProvider(options.provider, request, options, signal)).text);
      } catch (error: unknown) {
        if (signal.aborted || !isTransient(error)) throw error;
      }
      if (verdict === undefined) unread += 1;
      else verdicts.set(view, [...(verdicts.get(view) ?? []), { verdict, now, rank }]);
    }),
    {
      concurrency: AT_ONCE,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
  );
  const settled = new Set<string>();
  const changes = unsettled.flatMap((view): ReportChange[] => {
    const found = [...(verdicts.get(view) ?? [])].sort((a, b) => a.rank - b.rank);
    const { key, before } = view;
    // One place that still says it is enough, whatever else is near it.
    if (found.some(({ verdict }) => verdict === "agrees")) {
      if (key !== undefined) settled.add(key);
      return [];
    }
    const other = found.find(({ verdict }) => verdict === "changed");
    if (other === undefined) return [];
    if (key !== undefined) settled.add(key);
    return [{ key: `view|${before.text}|${other.now.text}`, kind: "view", before, now: other.now }];
  });
  return { changes, settled, notRead: pairs.length - asked.length + unread };
}
