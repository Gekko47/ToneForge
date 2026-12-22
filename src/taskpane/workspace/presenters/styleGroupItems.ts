/**
 * Style group decision cards (Batch 23 / W3.5).
 *
 * Each non-consistent variant group becomes one `ReviewItem` rendered through
 * `ReviewItemCard`. Counts, previews and manual edits come from the pure
 * resolution builder. A safe exact group's profile-following choice is
 * preselected and applies in one press; profile conflicts, no-dominant groups
 * and silent mixed groups preselect nothing and require a choice.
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
import type { ReviewItem, ReviewPassage } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import {
  documentSentence,
  exemptSummaryFor,
  formsSentence,
  groupOccurrences,
  locationLabel,
  profileExpectationSentence,
  VARIANT_STATUS_LABELS,
} from "./styleGroupSummary";
import {
  resolutionsFor,
  STYLE_GROUP_RESOLUTION_IDS,
  type StyleGroupItemActions,
} from "./styleGroupOptions";

export {
  buildStyleSummaryRows,
  orderSummaryRows,
  TRACKED_OFF_CONFIRMATION,
  trackedOffConfirmation,
  styleGroupToast,
  type StyleSummaryRow,
} from "./styleGroupSummary";
export {
  preselectedOptionId,
  STYLE_GROUP_RESOLUTION_IDS,
  type StyleGroupItemActions,
} from "./styleGroupOptions";

export const STYLE_GROUP_ITEM_CLASS = "variant-group";

export interface StyleGroupItemsResult {
  readonly items: ReviewItem[];
  readonly onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

function passageFor(occurrence: VariantOccurrence): ReviewPassage {
  const label = locationLabel(occurrence.documentStart, occurrence.documentEnd);
  return {
    role: "this",
    label,
    excerpt: occurrence.text.slice(0, 240),
    locator: {
      label,
      nodeId: occurrence.nodeId,
      startOffset: occurrence.documentStart,
      endOffset: occurrence.documentEnd,
    },
  };
}

function priorityFor(status: VariantGroupSummary["status"]): ReviewItem["priority"] {
  if (status === "profile_conflict" || status === "no_dominant") return "high";
  if (status === "mixed") return "medium";
  return "info";
}

function itemFor(
  summary: VariantGroupSummary,
  allOccurrences: readonly VariantOccurrence[],
  actions: StyleGroupItemActions,
): ReviewItem {
  const occurrences = groupOccurrences(summary, allOccurrences);
  const rule = ruleInfoFor(summary);
  const summaryText = [
    documentSentence(summary),
    profileExpectationSentence(summary),
    formsSentence(summary),
    exemptSummaryFor(summary, allOccurrences),
  ]
    .filter((part) => part.length > 0)
    .join(" ");
  const examples = occurrences
    .filter((occurrence) => occurrence.exempt === undefined)
    .slice(0, 5)
    .map(passageFor);
  return {
    key: summary.groupKey,
    engine: "style",
    itemClass: STYLE_GROUP_ITEM_CLASS,
    priority: priorityFor(summary.status),
    confidence: "high",
    headline: `${summary.label}: ${documentSentence(summary).replace(/\.$/, "")}`,
    summary: summaryText,
    whyItMatters: "Consistent style helps readers trust the document.",
    passages: examples,
    resolutions: resolutionsFor(summary, allOccurrences, actions),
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
  actions: StyleGroupItemActions = {},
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
    if (resolution.id === STYLE_GROUP_RESOLUTION_IDS.goTo) {
      const first = groupOccurrences(summary, occurrences).find(
        (occurrence) => occurrence.exempt === undefined,
      );
      if (first !== undefined) actions.goToOccurrence?.(summary, first);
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
    if (resolution.id === STYLE_GROUP_RESOLUTION_IDS.next) {
      actions.nextGroup?.(summary);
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
