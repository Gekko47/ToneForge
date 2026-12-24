/** Build the reader's comparison for one issue from its statement cluster. */
import type { ConsistencyIssue, ExpertReportClaim } from "../contracts";
import type {
  ComparisonLocation,
  ComparisonPosition,
  ComparisonView,
  ExplainedDifference,
} from "../contracts/comparison";
import type { NormalisedClaim } from "../normalisation";
import { quantityKey } from "../normalisation/quantities";
import {
  confidenceSentence,
  DECISION_QUESTION,
  EXPLAINED_REASONS,
  headlineFor,
  NEXT_STEPS,
} from "./explanations";
import { verdictClassFor } from "./verdictClass";

const MAX_EXCERPT = 240;
const MAX_LOCATIONS = 5;

/** Same subject, predicate, scenario and basis. */
function clusterKey(claim: ExpertReportClaim): string {
  return [
    [...claim.subjectIds].sort().join("+"),
    claim.predicate.text,
    claim.scenario?.type ?? "",
    claim.quantum?.basis ?? claim.delay?.durationBasis ?? "",
  ].join("|");
}

/** One linear pass over the claims; returns the cluster of any claim id. */
export function indexClusters(
  claims: readonly NormalisedClaim[],
): (claimId: string) => readonly NormalisedClaim[] {
  const groups = new Map<string, NormalisedClaim[]>();
  const keyOf = new Map<string, string>();
  claims.forEach((entry) => {
    const key = clusterKey(entry.claim);
    keyOf.set(entry.claim.id, key);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [entry]);
    else group.push(entry);
  });
  return (claimId) => groups.get(keyOf.get(claimId) ?? "") ?? [];
}

function positionOf(entry: NormalisedClaim): { key: string; words: string } {
  const { polarity } = entry.claim;
  if (entry.values.length === 0) {
    return { key: polarity, words: polarity === "negative" ? "Denied" : "Stated" };
  }
  return {
    key: `${polarity}:${entry.values.map((value) => quantityKey(value) ?? value.raw).join("|")}`,
    words: entry.values.map((value) => value.raw).join(", "),
  };
}

export function locationOf(claim: ExpertReportClaim): ComparisonLocation {
  const { evidence } = claim;
  return {
    section: evidence.sectionPath.at(-1) ?? evidence.sectionId ?? "",
    excerpt: evidence.exactText.slice(0, MAX_EXCERPT),
    nodeIds: [evidence.paragraphId],
    range: { start: evidence.startOffset, end: evidence.endOffset },
    ...(claim.evidenceBasis === undefined ? {} : { evidenceBasis: String(claim.evidenceBasis) }),
  };
}

const CHECK_LABELS: readonly (readonly [string, readonly string[]])[] = [
  ["Same subject", ["Same entity", "Same event"]],
  ["Same period", ["Comparable dates", "Comparable data dates", "Same valuation period"]],
  ["Same scenario", ["Same scenario"]],
  ["Same basis", ["Same contractual basis", "Same programme basis"]],
  ["Same scope", ["Same scope"]],
  ["Values disagree", ["Values incompatible"]],
  ["Units compatible", ["Same measurement basis", "Compatible currency"]],
];

function checksFor(issue: ConsistencyIssue): ComparisonView["checks"] {
  return CHECK_LABELS.map(([label, sources]) => {
    const row = issue.whyConfidence?.find((entry) => sources.includes(entry.label));
    if (row === undefined) return { label, result: "not_applicable" as const };
    const failed = /^(Disproven|Does not hold)/.test(row.strength);
    return { label, result: failed ? ("failed" as const) : ("passed" as const) };
  });
}

interface Group {
  readonly words: string;
  readonly entries: NormalisedClaim[];
}

interface Grouped {
  readonly size: number;
  /** Largest group first. */
  readonly sorted: readonly Group[];
  readonly top: number;
  readonly leading: ReadonlySet<string>;
  readonly ids: ReadonlySet<string>;
}

function group(members: Iterable<NormalisedClaim>): Grouped {
  const groups = new Map<string, Group>();
  const ids = new Set<string>();
  for (const entry of members) {
    ids.add(entry.claim.id);
    const { key, words } = positionOf(entry);
    const existing = groups.get(key);
    if (existing === undefined) groups.set(key, { words, entries: [entry] });
    else existing.entries.push(entry);
  }
  const sorted = [...groups.values()].sort((a, b) => b.entries.length - a.entries.length);
  const leading = new Set(sorted[0]?.entries.map((entry) => entry.claim.id));
  return { size: ids.size, ids, sorted, top: sorted[0]?.entries.length ?? 0, leading };
}

/** Each cluster is grouped once, however many issues point into it. */
const grouped = new WeakMap<readonly NormalisedClaim[], Grouped>();

function groupedWith(
  cluster: readonly NormalisedClaim[],
  involved: readonly NormalisedClaim[],
): Grouped {
  let base = grouped.get(cluster);
  if (base === undefined) {
    base = group(cluster);
    grouped.set(cluster, base);
  }
  const outside = involved.filter((entry) => !base.ids.has(entry.claim.id));
  return outside.length === 0 ? base : group([...cluster, ...new Set(outside)]);
}

export function buildComparisonView(
  issue: ConsistencyIssue,
  cluster: readonly NormalisedClaim[],
  claims: ReadonlyMap<string, NormalisedClaim>,
): ComparisonView {
  const involved = issue.nodeIds
    .map((id) => claims.get(id))
    .filter((entry): entry is NormalisedClaim => entry !== undefined);
  const { size, sorted, top, leading } = groupedWith(cluster, involved);
  const majority = top > (sorted[1]?.entries.length ?? 0) ? top : null;
  const involvesMinority = involved.some((entry) => !leading.has(entry.claim.id));
  const verdictClass = verdictClassFor(issue, {
    size,
    majority,
    involvesMinority,
  });
  const positions: ComparisonPosition[] = sorted.map((group) => ({
    value: group.words,
    count: group.entries.length,
    outlier: verdictClass === "differs" && group.entries.length < top,
    locations: group.entries.slice(0, MAX_LOCATIONS).map((entry) => locationOf(entry.claim)),
  }));
  const predicate = involved[0]?.claim.predicate.text ?? "";
  const needed = verdictClass === "conflict" || verdictClass === "differs";
  return {
    verdictClass,
    confidence: {
      level: issue.verification?.confidence ?? "low",
      sentence: confidenceSentence(issue.verification?.label),
    },
    headline: headlineFor(issue.checkId, verdictClass, majority ?? 0),
    subject: predicate,
    predicate,
    positions,
    clusterSize: size,
    ...(verdictClass === "differs" && majority !== null ? { majorityCount: majority } : {}),
    checks: checksFor(issue),
    decision: needed ? { needed, question: DECISION_QUESTION } : { needed },
    nextStep: NEXT_STEPS[verdictClass],
  };
}

export function attachComparisons(
  issues: readonly ConsistencyIssue[],
  claims: readonly NormalisedClaim[],
): ConsistencyIssue[] {
  const clusterOf = indexClusters(claims);
  const byId = new Map(claims.map((entry) => [entry.claim.id, entry]));
  return issues.map((issue) => ({
    ...issue,
    comparison: buildComparisonView(issue, clusterOf(issue.nodeIds[0] ?? ""), byId),
  }));
}

/** The "checked and explained" entry for an outcome, or null when it has none. */
export function explainedDifference(
  outcome: string,
  pair: readonly (NormalisedClaim | undefined)[],
): ExplainedDifference[] {
  const reason = EXPLAINED_REASONS[outcome];
  const [left, right] = pair;
  if (reason === undefined || left === undefined || right === undefined) return [];
  return [{ reason, left: locationOf(left.claim), right: locationOf(right.claim) }];
}
