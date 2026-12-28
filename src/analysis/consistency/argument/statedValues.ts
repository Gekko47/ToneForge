/**
 * SB-1 and SB-2: two values given for one thing, however each sentence words it.
 *
 * Code reads the values out of the sentences and compares them. The AI is asked only
 * whether both are the value of the same thing, never which is right.
 */
import { sameValueKind } from "../alignment/renderValue";
import type { ConsistencyCheckId, ConsistencyIssue, ExpertReportClaim } from "../contracts";
import { makeCandidate } from "../candidates/kit";
import { buildIssue } from "../issues";
import type { NormalisedClaim } from "../normalisation";
import { quotedValues, valuesAgree, type Quoted } from "../verification/valueReparse";
import { compare } from "./ask";
import { mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { holderOf, mayConflict } from "./denial";
import { oneOf, remember } from "./related";
import type { ReportSentence } from "./sentences";

/** Two statements of one value, in the order they appear. */
export interface ValuePair {
  readonly kind: Quoted["kind"];
  readonly claimIds: readonly [string, string];
  /** The whole sentences, which another check may also have paired. */
  readonly texts: readonly [string, string];
}

interface Stated {
  readonly value: Quoted;
  readonly claim: ExpertReportClaim;
}

const WORDS =
  "two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const COUNT = new RegExp(`\\b(${WORDS.join("|")}) ([a-z]{3,})\\b`, "gi");

/** "Twelve boreholes". "One" is left out, because it is seldom a count. */
function numberWords(text: string): Quoted[] {
  return [...text.matchAll(COUNT)].map(([raw, word = "", unit = ""]) => ({
    raw,
    kind: "number",
    value: WORDS.indexOf(word.toLowerCase()) + 2,
    unit: unit.toLowerCase(),
    decimals: 0,
    approximate: false,
  }));
}

/** "1 March through 14 March 2026" gives two dates, though only one has its year. */
const DAY_AND_MONTH =
  /\b\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)\b|\b\d{1,2}(?= ?(?:to|and|[-–]) ?\d{1,2} [A-Z])/g;

/** The only value a text gives. With two, nothing says which one the other text means. */
function onlyValue(text: string): Quoted | undefined {
  if ((text.match(DAY_AND_MONTH) ?? []).length > 1) return undefined;
  const values = quotedValues(text);
  const [value, ...more] = values.length > 0 ? values : numberWords(text);
  return more.length === 0 ? value : undefined;
}

function statedIn({ text, claims }: ReportSentence): Stated | undefined {
  const value = onlyValue(text);
  if (value === undefined) return undefined;
  const claim = claims.find(({ evidence }) => onlyValue(evidence.exactText)?.raw === value.raw);
  return claim === undefined ? undefined : { value, claim };
}

/** The smallest step a figure commits to: £1.2 million is given to the nearest 100,000. */
const stepOf = ({ scale = 1, decimals }: Quoted): number => scale / 10 ** decimals;

/** "£1.2 million" and "£1,204,300" are one figure, given more and less exactly. */
function isRounding(a: Quoted, b: Quoted): boolean {
  if (a.kind === "date" || a.unit !== b.unit || stepOf(a) === stepOf(b)) return false;
  const step = Math.max(stepOf(a), stepOf(b));
  return Math.round(a.value / step) === Math.round(b.value / step);
}

const differ = (a: Quoted, b: Quoted): boolean =>
  sameValueKind(a, b) && !valuesAgree(a, b) && !isRounding(a, b);

export function planStatedValues(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan<readonly ValuePair[]> {
  const stated = remember(statedIn);
  const usable = mayConflict(input, questions).filter((sentence) => stated(sentence) !== undefined);
  const comparable = oneOf(usable);
  const all = usable.flatMap((later) => {
    const own = stated(later);
    if (own === undefined) return [];
    const options = input.related(
      later,
      (earlier) => {
        const other = comparable(earlier) ? stated(earlier) : undefined;
        return (
          other !== undefined &&
          earlier.order < later.order &&
          holderOf(earlier) === holderOf(later) &&
          differ(other.value, own.value)
        );
      },
      { limit: 6, atLeast: 2 },
    );
    return options.length === 0 ? [] : [{ later, own, options }];
  });
  const asked = all.slice(0, mostFollowed(input)).map(({ later, own, options }) => ({
    later,
    own,
    same: compare(`value-${later.id}`, "sameValue", later.inContext, options),
  }));
  return {
    skipped: all.length - asked.length,
    tasks: asked.flatMap(({ same }) => same.tasks),
    read: (given) =>
      asked.flatMap(({ later, own, same }) =>
        (same.matches(given) ?? []).flatMap((earlier): ValuePair[] => {
          const other = stated(earlier);
          if (other === undefined) return [];
          return [
            {
              kind: own.value.kind,
              claimIds: [other.claim.id, own.claim.id],
              texts: [earlier.text, later.text],
            },
          ];
        }),
      ),
  };
}

/**
 * How far one answer that two sentences concern the same thing is trusted. UNCALIBRATED:
 * the AI gives no figure of its own here.
 */
const SAME_THING_CONFIDENCE = 0.75;

const pairKey = (ids: readonly string[]): string => [...ids].sort().join("|");

/** The pairs as the findings the figure and date checks make, leaving out those they have. */
export function valueIssues(
  pairs: readonly ValuePair[],
  claims: readonly NormalisedClaim[],
  already: readonly ConsistencyIssue[],
  /** The checks chosen for this run. None means all of them. */
  chosen: readonly ConsistencyCheckId[],
): ConsistencyIssue[] {
  const byId = new Map(claims.map((entry) => [entry.claim.id, entry]));
  const known = new Set(already.map(({ nodeIds }) => pairKey(nodeIds)));
  return pairs.flatMap(({ kind, claimIds }, index) => {
    const [left, right] = claimIds.map((id) => byId.get(id));
    const checkId = kind === "date" ? "C3" : "C2";
    if (left === undefined || right === undefined || known.has(pairKey(claimIds))) return [];
    if (chosen.length > 0 && !chosen.includes(checkId)) return [];
    const about = left.claim.predicate.text;
    const issue = buildIssue({
      candidate: makeCandidate(
        checkId,
        9_000 + index,
        kind === "date"
          ? { kind: "event", description: about }
          : { kind: "quantum", measure: about, unit: "" },
        claimIds,
        {
          reasonCodes: ["same-value-asked"],
          sharedEntityIds: [],
          sharedEventIds: [],
          sharedProgrammeIds: [],
          sharedMetricIds: [],
        },
        [],
      ),
      checkId,
      claims: [left, right],
      dOutcome: "D-CONFLICT",
      confidence: { point: SAME_THING_CONFIDENCE },
      deterministicAnswers: [
        { question: "E-VALUE-INCOMPATIBLE", holds: true, reason: "read from both sentences" },
      ],
      modelAnswers: [
        {
          question: "E-EVENT-SAME",
          holds: true,
          reason: "same thing",
          confidence: SAME_THING_CONFIDENCE,
        },
      ],
      reasonCodes: ["value-mismatch"],
      actionable: false,
    });
    return issue === null ? [] : [issue];
  });
}
