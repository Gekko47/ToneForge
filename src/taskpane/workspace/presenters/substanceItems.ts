/** The Substance presenter (Batch 16 / W2.7a): consistency issue groups -> `ReviewItem`s. */
import type { ConsistencyIssueGroup } from "../../../analysis/consistency/grouping";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import type { Confidence, ReviewItem, ReviewPassage } from "../reviewItem";
import {
  leadOf,
  namesFor,
  resolutionsFor,
  sectionOf,
  SUBSTANCE_RESOLUTION_IDS,
  UNLOCATABLE_REASON,
  type StatementSide,
  type SubstanceItemActions,
} from "./substanceOptions";
import { quotedPlace } from "./placedItems";
import type { RecheckOutcome, ResolutionOption } from "../resolutions";

export * from "./substanceOptions";

export interface SubstanceItemsResult {
  items: ReviewItem[];
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

const MAX_EXCERPT = 240;
const ADVISORY =
  "Checking for disagreements only points out places to look — it will never change the document on its own.";
const SEVERITY_PRIORITY: Readonly<Record<ConsistencyIssue["severity"], ReviewItem["priority"]>> = {
  error: "high",
  warning: "medium",
  info: "low",
};
const RECHECK_FALLBACK: RecheckOutcome = {
  status: "needsRecheck",
  note: "Re-check runs on the cached engine for changed statements.",
};

function confidenceOf(issue: ConsistencyIssue): Confidence {
  if (issue.confidence >= 0.8) return "high";
  if (issue.confidence >= 0.5) return "moderate";
  return "low";
}

function sectionLabel(section: string, fallback: string): string {
  const trimmed = section.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function passageOf(
  issue: ConsistencyIssue,
  side: StatementSide,
  value: string | undefined,
): ReviewPassage {
  const index = side === "left" ? 0 : 1;
  const label = sectionLabel(
    side === "left" ? issue.evidence.sectionLeft : issue.evidence.sectionRight,
    side === "left" ? "Statement A" : "Statement B",
  );
  const raw = side === "left" ? issue.evidence.left : issue.evidence.right;
  const locator: ReviewPassage["locator"] = { label };
  const nodeId = issue.nodeIds[index];
  if (nodeId !== undefined) locator.nodeId = nodeId;
  const range = side === "left" ? issue.ranges?.left : issue.ranges?.right;
  if (range !== undefined && range.start >= 0 && range.end >= range.start) {
    locator.startOffset = range.start;
    locator.endOffset = range.end;
  }
  const excerpt = raw.trim().slice(0, MAX_EXCERPT);
  return {
    role: side === "left" ? "this" : "compared",
    label,
    excerpt,
    locator,
    ...(value === undefined || !excerpt.includes(value)
      ? {}
      : { marks: [[excerpt.indexOf(value), excerpt.indexOf(value) + value.length]] }),
    ...(issue.ranges === undefined ? { unavailable: UNLOCATABLE_REASON } : {}),
  };
}

const CHECK_WORDS = { passed: "yes", failed: "no", not_applicable: "not checked" } as const;

function checkedLines(issue: ConsistencyIssue): string[] {
  const checks = issue.comparison?.checks ?? [];
  if (checks.length === 0) return [];
  return ["What was checked:", ...checks.map((c) => `- ${c.label}: ${CHECK_WORDS[c.result]}`)];
}

function summaryFor(group: ConsistencyIssueGroup): string {
  const lead = leadOf(group);
  const leftLabel = sectionLabel(lead.evidence.sectionLeft, "Statement A");
  const rightLabel = sectionLabel(lead.evidence.sectionRight, "Statement B");
  return [
    lead.comparison?.headline ?? group.title,
    `Statement A (${leftLabel}): ${lead.evidence.left}`,
    `Statement B (${rightLabel}): ${lead.evidence.right}`,
    ...checkedLines(lead),
  ].join("\n");
}

function recheckFor(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ReviewItem["recheck"] {
  return {
    mode: "local",
    run: (): Promise<RecheckOutcome> =>
      actions.recheck !== undefined
        ? actions.recheck(group)
        : Promise.resolve({ ...RECHECK_FALLBACK }),
  };
}

function detailsFor(group: ConsistencyIssueGroup, lead: ConsistencyIssue): ReviewItem["details"] {
  const rows = [
    { label: "Check", value: `${lead.checkId} · ${lead.title}` },
    { label: "Statement A", value: sectionLabel(lead.evidence.sectionLeft, "Statement A") },
    { label: "Statement B", value: sectionLabel(lead.evidence.sectionRight, "Statement B") },
  ];
  if (group.issues.length > 1) {
    rows.push({
      label: "Repeats",
      value: `${group.issues.length} reports collapsed into one item`,
    });
  }
  const note = lead.reason?.trim() ?? "";
  if (note.length > 0) rows.push({ label: "Note", value: note });
  return { title: "What was checked", rows };
}

const BANNERS = {
  conflict: "Conflicts: decide which is correct",
  differs: "Differs from the rest of the document",
  possible: "Possible conflicts",
} as const;

function comparisonFor(lead: ConsistencyIssue): Partial<ReviewItem> {
  const view = lead.comparison;
  if (view === undefined || view.verdictClass === "explained") return {};
  return {
    comparison: {
      banner: BANNERS[view.verdictClass],
      confidence: view.confidence.sentence,
      positions: view.positions.map((position) => ({
        value: position.value,
        count: `${position.count} ${position.count === 1 ? "place" : "places"}`,
        ...(position.locations[0]?.evidenceBasis === undefined
          ? {}
          : { basis: position.locations[0].evidenceBasis.replace(/_/g, " ") }),
      })),
      ...(view.majorityCount === undefined
        ? {}
        : { alsoStated: `Also stated in ${view.majorityCount} other places.` }),
      checks: view.checks,
    },
  };
}

/** Plain words for how the difference was confirmed (findings UX §5.7). */
function confidenceWordsOf(issue: ConsistencyIssue): string | undefined {
  const verification = issue.verification;
  if (verification === undefined) return undefined;
  if (verification.tier === "direct") return "Found by comparison";
  if (verification.tier === "possible") return "Possible";
  return verification.confidence === "high" ? "Two models agree" : "Checked twice";
}

function locationFor(lead: ConsistencyIssue): string {
  if (lead.evidence.sectionLeft.trim() === "" && lead.evidence.sectionRight.trim() === "") {
    return quotedPlace(lead.evidence.left);
  }
  const left = sectionOf(lead, "left");
  const right = sectionOf(lead, "right");
  if (left === right) return left;
  return `${left} and ${right.replace(/^Section /, "")}`;
}

function itemFor(group: ConsistencyIssueGroup, actions: SubstanceItemActions): ReviewItem {
  const lead = leadOf(group);
  const values = actions.values?.(lead) ?? null;
  const chosen = actions.chosen?.(group) ?? null;
  const alignment = actions.alignment?.(group) ?? null;
  const words = confidenceWordsOf(lead);
  const notice =
    chosen === null
      ? "Which is right?"
      : alignment?.status === "refused"
        ? alignment.reason
        : undefined;
  return {
    key: group.key,
    engine: "substance",
    itemClass: lead.checkId,
    priority: SEVERITY_PRIORITY[lead.severity],
    confidence: lead.verification?.confidence ?? confidenceOf(lead),
    ...(words === undefined ? {} : { confidenceLabel: words }),
    headline: lead.comparison?.headline ?? group.title,
    summary: lead.comparison?.nextStep ?? lead.detail,
    whyItMatters: ADVISORY,
    ...comparisonFor(lead),
    ...(notice === undefined ? {} : { notice }),
    passages: [passageOf(lead, "left", values?.[0]), passageOf(lead, "right", values?.[1])],
    location: locationFor(lead),
    resolutions: resolutionsFor(group, actions),
    recheck: recheckFor(group, actions),
    related: [],
    details: detailsFor(group, lead),
  };
}

/** Build Substance review items and the resolution dispatcher for one grouped report. */
export function buildSubstanceItems(
  groups: readonly ConsistencyIssueGroup[],
  actions: SubstanceItemActions = {},
): SubstanceItemsResult {
  const byKey = new Map<string, ConsistencyIssueGroup>();
  const items = groups.map((group) => {
    byKey.set(group.key, group);
    return itemFor(group, actions);
  });
  function onResolution(item: ReviewItem, resolution: ResolutionOption): void {
    const group = byKey.get(item.key);
    if (group === undefined) return;
    switch (resolution.id) {
      case SUBSTANCE_RESOLUTION_IDS.statementA:
        actions.chooseStatement?.(group, "left");
        return;
      case SUBSTANCE_RESOLUTION_IDS.statementB:
        actions.chooseStatement?.(group, "right");
        return;
      case SUBSTANCE_RESOLUTION_IDS.notConflict:
        actions.notConflict?.(group);
        return;
      case SUBSTANCE_RESOLUTION_IDS.goTo:
        actions.goTo?.(group, "left");
        return;
      case SUBSTANCE_RESOLUTION_IDS.goToB:
        actions.goTo?.(group, "right");
        return;
      case SUBSTANCE_RESOLUTION_IDS.makeMatch:
        actions.makeMatch?.(group);
        return;
      case SUBSTANCE_RESOLUTION_IDS.changeChoice:
        actions.changeChoice?.(group);
        return;
      case SUBSTANCE_RESOLUTION_IDS.fixMyself: {
        const kept = actions.chosen?.(group) ?? null;
        if (kept !== null) actions.fixMyself?.(group, kept === "left" ? "right" : "left");
        return;
      }
      case SUBSTANCE_RESOLUTION_IDS.replace: {
        const kept = actions.chosen?.(group) ?? null;
        if (kept !== null) actions.replace?.(group, kept === "left" ? "right" : "left");
        return;
      }
      case SUBSTANCE_RESOLUTION_IDS.keepName: {
        const kept = actions.chosen?.(group) ?? null;
        const names = kept === null ? null : namesFor(leadOf(group), kept);
        if (names !== null) actions.keepName?.(group, names.instead, names.kept);
        return;
      }
      case SUBSTANCE_RESOLUTION_IDS.recheckAi:
        actions.recheckWithAi?.(group);
        return;
      case SUBSTANCE_RESOLUTION_IDS.skip:
        actions.skip?.(group);
        return;
      case SUBSTANCE_RESOLUTION_IDS.copySummary:
        actions.copySummary?.(group, summaryFor(group));
        return;
      default:
        return;
    }
  }
  return { items, onResolution };
}
