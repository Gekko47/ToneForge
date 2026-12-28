/**
 * Style group decision cards (Batch 23 / W3.5).
 *
 * Each non-consistent variant group becomes one `ReviewItem` rendered through
 * `ReviewItemCard`. Counts, previews and manual edits come from the pure
 * resolution builder. A safe exact group's profile-following choice is
 * preselected and applies in one press; no-dominant groups and silent mixed groups
 * preselect nothing and require a choice.
 */
import type { DeterministicReviewReport } from "../../../analysis/deterministic/contracts";
import {
  buildResolution,
  ruleInfoFor,
  type ProfilePatch,
  type VariantGroupSummary,
  type VariantOccurrence,
} from "../../../rules/variants";
import type { ItemStatus } from "../statuses";
import type { Place } from "../place";
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import {
  groupHeadline,
  exemptSummaryFor,
  groupOccurrences,
  profileExpectationSentence,
  VARIANT_STATUS_LABELS,
} from "./styleGroupSummary";
import {
  resolutionsFor,
  STYLE_GROUP_RESOLUTION_IDS,
  type StyleGroupItemActions,
} from "./styleGroupOptions";
import { spanPassage } from "./passages";

export {
  buildStyleSummaryRows,
  orderSummaryRows,
  changedSentence,
  type StyleSummaryRow,
} from "./styleGroupSummary";
export {
  preselectedOptionId,
  STYLE_GROUP_RESOLUTION_IDS,
  type StyleGroupItemActions,
} from "./styleGroupOptions";

export const STYLE_GROUP_ITEM_CLASS = "variant-group";
/** Passages quoted on one group; the sheet lists the first few and counts the rest. */
const MAX_PASSAGES = 40;

export interface StyleGroupItemsResult {
  readonly items: ReviewItem[];
  readonly onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

function priorityFor(status: VariantGroupSummary["status"]): ReviewItem["priority"] {
  // An even split breaks no rule the author set, so it is worth a look, not fixed first.
  if (status === "profile_conflict") return "high";
  if (status === "mixed" || status === "no_dominant") return "medium";
  return "info";
}

const NO_AUTOMATIC_CHANGE = "There is no automatic change for this; edit these places by hand.";

function itemFor(
  summary: VariantGroupSummary,
  allOccurrences: readonly VariantOccurrence[],
  actions: StyleGroupItemActions & { place?: Place },
): ReviewItem {
  const occurrences = groupOccurrences(summary, allOccurrences);
  const rule = ruleInfoFor(summary);
  const summaryText = [
    profileExpectationSentence(summary),
    exemptSummaryFor(summary, allOccurrences),
  ]
    .filter((part) => part.length > 0)
    .join(" ");
  const checked = occurrences
    .filter((occurrence) => occurrence.exempt === undefined)
    .slice(0, MAX_PASSAGES);
  const passages = checked.map((occurrence, index) =>
    spanPassage({
      role: "this",
      text: occurrence.text,
      nodeId: occurrence.nodeId,
      start: occurrence.documentStart,
      end: occurrence.documentEnd,
      fallbackLabel: checked.length === 1 ? "This passage" : `Place ${index + 1}`,
      place: actions.place,
    }),
  );
  const resolutions = resolutionsFor({
    summary,
    occurrences: allOccurrences,
    actions,
    passageStarts: checked.map((occurrence) => occurrence.documentStart),
  });
  return {
    ...(resolutions.some((entry) => entry.kind === "apply") ? {} : { notice: NO_AUTOMATIC_CHANGE }),
    key: summary.groupKey,
    engine: "style",
    itemClass: STYLE_GROUP_ITEM_CLASS,
    priority: priorityFor(summary.status),
    confidence: "high",
    headline: groupHeadline(summary),
    summary: summaryText,
    whyItMatters: "Consistent style helps readers trust the document.",
    passages,
    location: "Whole document",
    tally: summary.forms.map((form) => ({ label: form.label, count: form.count })),
    resolutions,
    recheck: { mode: "live" },
    related: [],
    details: {
      title: "Technical details",
      rows: [
        { label: "Rule", value: rule.ruleId },
        { label: "Category", value: rule.category },
        { label: "Group key", value: summary.groupKey },
        { label: "Family", value: summary.family },
        { label: "Profile field", value: rule.profilePath },
        { label: "Status", value: VARIANT_STATUS_LABELS[summary.status] },
        { label: "Checked occurrences", value: String(summary.nonExemptCount) },
        { label: "Excluded occurrences", value: String(summary.exemptCount) },
      ],
    },
  };
}

/** The canonical profile patch for a group's dominant form, when expressible. */
export function profilePatchForGroup(
  summary: VariantGroupSummary,
  occurrences: readonly VariantOccurrence[],
): ProfilePatch | undefined {
  return buildResolution(summary, "update_profile", occurrences).profilePatch;
}

/** Status after a live re-scan: fixed only when the group is consistent (or gone). */
export function groupRecheckStatus(
  report: Pick<DeterministicReviewReport, "variantGroups"> | null,
  groupKey: string,
): { status: ItemStatus; group: VariantGroupSummary | null } {
  const group = report?.variantGroups.find((entry) => entry.groupKey === groupKey) ?? null;
  if (group === null) return { status: "fixed", group: null };
  return { status: group.status === "consistent" ? "fixed" : "open", group };
}

export function buildStyleGroupItems(
  report: DeterministicReviewReport,
  actions: StyleGroupItemActions & { place?: Place } = {},
  options: { includeConsistent?: boolean } = {},
): StyleGroupItemsResult {
  const occurrences = report.variantOccurrences ?? [];
  const groups = report.variantGroups.filter(
    (summary) => options.includeConsistent === true || summary.status !== "consistent",
  );
  const byKey = new Map(groups.map((summary) => [summary.groupKey, summary] as const));
  const items = groups.map((summary) => itemFor(summary, occurrences, actions));

  function onResolution(item: ReviewItem, resolution: ResolutionOption): void {
    const summary = byKey.get(item.key);
    if (summary === undefined) return;
    if (resolution.id.startsWith(STYLE_GROUP_RESOLUTION_IDS.goTo)) {
      const checked = groupOccurrences(summary, occurrences).filter(
        (occurrence) => occurrence.exempt === undefined,
      );
      const occurrence = checked[resolution.passage ?? 0];
      if (occurrence !== undefined) actions.goToOccurrence?.(summary, occurrence);
      return;
    }
    if (resolution.id === STYLE_GROUP_RESOLUTION_IDS.skip) {
      actions.skipGroup?.(summary);
      return;
    }
    if (resolution.id === STYLE_GROUP_RESOLUTION_IDS.ignore) {
      actions.ignoreGroup?.(summary);
      return;
    }
    if (!resolution.id.startsWith(STYLE_GROUP_RESOLUTION_IDS.optionPrefix)) return;
    const optionId = resolution.id.slice(STYLE_GROUP_RESOLUTION_IDS.optionPrefix.length);
    if (optionId === "update_profile") {
      const patch = profilePatchForGroup(summary, occurrences);
      if (patch !== undefined) actions.updateProfile?.(summary, patch);
      return;
    }
    void actions.applyChoice?.(summary, optionId);
  }

  return { items, onResolution };
}
