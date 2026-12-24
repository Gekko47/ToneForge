/** The Substance presenter (Batch 16 / W2.7a): consistency issue groups -> `ReviewItem`s. */
import type { ConsistencyIssueGroup } from "../../../analysis/consistency/grouping";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import type { Confidence, ReviewItem, ReviewPassage } from "../reviewItem";
import type { RecheckOutcome, ResolutionOption } from "../resolutions";

export const SUBSTANCE_RESOLUTION_IDS = {
  statementA: "substance-statement-a",
  statementB: "substance-statement-b",
  investigate: "substance-investigate",
  notConflict: "substance-not-conflict",
  goTo: "substance-go-to",
  goToB: "substance-go-to-b",
  makeMatch: "substance-make-match",
  replace: "substance-replace",
  skip: "substance-skip",
  copySummary: "substance-copy-summary",
} as const;

export type StatementSide = "left" | "right";

export interface SubstanceItemActions {
  chooseStatement?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  investigate?: (group: ConsistencyIssueGroup) => void;
  notConflict?: (group: ConsistencyIssueGroup) => void;
  goTo?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Write new wording for one statement, after the other was chosen. */
  replace?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Propose changing the value of the statement that was not kept. */
  makeMatch?: (group: ConsistencyIssueGroup, keep: StatementSide) => void;
  /** The statement the author has decided to keep, if any. */
  chosen?: (group: ConsistencyIssueGroup) => StatementSide | null;
  skip?: (group: ConsistencyIssueGroup) => void;
  copySummary?: (group: ConsistencyIssueGroup, summary: string) => void;
  recheck?: (group: ConsistencyIssueGroup) => Promise<RecheckOutcome>;
}

export interface SubstanceItemsResult {
  items: ReviewItem[];
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

export const UNLOCATABLE_REASON =
  "This statement could not be placed in the document, so there is nothing to go to.";
export const CHOOSE_FIRST = "Choose which statement is correct first.";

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

function disabled(reason: string): Pick<ResolutionOption, "enabled" | "disabledReason"> {
  return { enabled: false, disabledReason: reason };
}

function leadOf(group: ConsistencyIssueGroup): ConsistencyIssue {
  const lead = group.issues[0];
  if (lead === undefined) throw new Error(`Empty consistency group for ${group.key}`);
  return lead;
}

function confidenceOf(issue: ConsistencyIssue): Confidence {
  if (issue.confidence >= 0.8) return "high";
  if (issue.confidence >= 0.5) return "moderate";
  return "low";
}

function sectionLabel(section: string, fallback: string): string {
  const trimmed = section.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function passageOf(issue: ConsistencyIssue, side: StatementSide): ReviewPassage {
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
  return {
    role: side === "left" ? "this" : "compared",
    label,
    excerpt: raw.trim().slice(0, MAX_EXCERPT),
    locator,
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

function decisionOption(
  id: string,
  kind: ResolutionOption["kind"],
  label: string,
  description: string,
  disabledReason: string,
  available: boolean,
): ResolutionOption {
  return {
    id,
    kind,
    label,
    description,
    ...(available ? { enabled: true } : disabled(disabledReason)),
  };
}

function goToOption(
  id: string,
  label: string,
  placed: boolean,
  actions: SubstanceItemActions,
): ResolutionOption {
  return decisionOption(
    id,
    "edit",
    label,
    "Move to the statement in the document.",
    placed ? "Going to the passage is not available in this view." : UNLOCATABLE_REASON,
    placed && actions.goTo !== undefined,
  );
}

function replaceOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption {
  const chosen = actions.chosen?.(group) ?? null;
  const lead = leadOf(group);
  const other = chosen === "left" ? lead.evidence.right : lead.evidence.left;
  return {
    ...decisionOption(
      SUBSTANCE_RESOLUTION_IDS.replace,
      "replace",
      "Write a replacement",
      "Reword the other statement; it is checked here before it is applied.",
      chosen === null ? CHOOSE_FIRST : "Writing a replacement is not available in this view.",
      chosen !== null && actions.replace !== undefined,
    ),
    preview: () => Promise.resolve({ before: other, after: other }),
  };
}

function makeMatchOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption {
  const chosen = actions.chosen?.(group) ?? null;
  const verified = (leadOf(group).verification?.tier ?? "possible") !== "possible";
  const reason = !verified
    ? "This difference is not confirmed, so there is nothing to copy across."
    : chosen === null
      ? CHOOSE_FIRST
      : "Changing the value is not available in this view.";
  return decisionOption(
    SUBSTANCE_RESOLUTION_IDS.makeMatch,
    "edit",
    "Make this match",
    "Preview changing only the value in the other statement.",
    reason,
    verified && chosen !== null && actions.makeMatch !== undefined,
  );
}

function resolutionsFor(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  const { ranges } = leadOf(group);
  return [
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.statementA,
      "decide",
      "Statement A",
      "Treat statement A as correct and mark statement B to fix.",
      "Choosing a statement is not available in this view.",
      actions.chooseStatement !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.statementB,
      "decide",
      "Statement B",
      "Treat statement B as correct and mark statement A to fix.",
      "Choosing a statement is not available in this view.",
      actions.chooseStatement !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.investigate,
      "decide",
      "Neither: investigate",
      "Keep this open with a note so you can check the source yourself.",
      "Keeping this open is not available in this view.",
      actions.investigate !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.notConflict,
      "notIssue",
      "Not a conflict",
      "Dismiss this as not a real disagreement and record why.",
      "Dismissing is not available in this view.",
      actions.notConflict !== undefined,
    ),
    goToOption(SUBSTANCE_RESOLUTION_IDS.goTo, "Go to statement A", ranges !== undefined, actions),
    goToOption(SUBSTANCE_RESOLUTION_IDS.goToB, "Go to statement B", ranges !== undefined, actions),
    makeMatchOption(group, actions),
    replaceOption(group, actions),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.skip,
      "acknowledge",
      "Acknowledge and skip",
      "Mark this as seen and leave the document unchanged.",
      "Acknowledging is not available in this view.",
      actions.skip !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.copySummary,
      "decide",
      "Copy summary",
      "Copy both statements, their locations and what was checked.",
      "Copying the summary is not available in this view.",
      actions.copySummary !== undefined,
    ),
  ];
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

const SECTIONS = {
  conflict: { title: "Conflicts: decide which is correct", collapsed: false },
  differs: { title: "Differs from the rest of the document", collapsed: false },
  possible: { title: "Possible conflicts", collapsed: true },
} as const;

function comparisonFor(lead: ConsistencyIssue): Partial<ReviewItem> {
  const view = lead.comparison;
  if (view === undefined || view.verdictClass === "explained") return {};
  return {
    section: { ...SECTIONS[view.verdictClass] },
    comparison: {
      banner: SECTIONS[view.verdictClass].title,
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

function itemFor(group: ConsistencyIssueGroup, actions: SubstanceItemActions): ReviewItem {
  const lead = leadOf(group);
  return {
    key: group.key,
    engine: "substance",
    itemClass: lead.checkId,
    priority: SEVERITY_PRIORITY[lead.severity],
    confidence: lead.verification?.confidence ?? confidenceOf(lead),
    headline: lead.comparison?.headline ?? group.title,
    summary: lead.comparison?.nextStep ?? lead.detail,
    whyItMatters: ADVISORY,
    ...comparisonFor(lead),
    passages: [passageOf(lead, "left"), passageOf(lead, "right")],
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
      case SUBSTANCE_RESOLUTION_IDS.investigate:
        actions.investigate?.(group);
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
      case SUBSTANCE_RESOLUTION_IDS.makeMatch: {
        const kept = actions.chosen?.(group) ?? null;
        if (kept !== null) actions.makeMatch?.(group, kept);
        return;
      }
      case SUBSTANCE_RESOLUTION_IDS.replace: {
        const chosen = actions.chosen?.(group) ?? null;
        if (chosen !== null) actions.replace?.(group, chosen === "left" ? "right" : "left");
        return;
      }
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
