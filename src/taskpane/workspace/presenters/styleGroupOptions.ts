/**
 * Resolution options for Style group decision cards (Batch 23).
 *
 * Builds the count-bearing choices, lazy previews and manual edit lists from
 * the pure resolution builder. The preselection rule lives here: a safe mixed
 * group whose profile expects one form preselects its profile-following choice.
 */
import {
  buildResolution,
  type VariantGroupSummary,
  type VariantOccurrence,
} from "../../../rules/variants";
import type { ChangePreview, ManualEdit, ResolutionOption } from "../resolutions";
import { locationLabel, UPDATE_PROFILE_VIEW_UNAVAILABLE } from "./styleGroupSummary";

/** A canonical profile patch proposed by `update_profile`. */
export interface ProfileAdoptionPatch {
  readonly path: readonly string[];
  readonly value: unknown;
}

export const STYLE_GROUP_RESOLUTION_IDS = {
  optionPrefix: "style-group-option:",
  goTo: "style-group-go-to",
  skip: "style-group-skip",
  ignore: "style-group-ignore",
  next: "style-group-next",
} as const;

export interface StyleGroupItemActions {
  applyChoice?: (group: VariantGroupSummary, optionId: string) => void | Promise<void>;
  updateProfile?: (group: VariantGroupSummary, patch: ProfileAdoptionPatch) => void | Promise<void>;
  goToOccurrence?: (group: VariantGroupSummary, occurrence: VariantOccurrence) => void;
  skipGroup?: (group: VariantGroupSummary) => void;
  ignoreGroup?: (group: VariantGroupSummary) => void;
  nextGroup?: (group: VariantGroupSummary) => void;
}

function describeOption(option: VariantGroupSummary["resolutions"][number]): string {
  if (!option.available) return "No automatic change is offered for this choice.";
  if (option.id === "update_profile") return "No document change; updates your profile.";
  const noun = option.changeCount === 1 ? "change" : "changes";
  const manual = option.manualCount > 0 ? `; ${option.manualCount} need manual editing` : "";
  if (option.changeCount === 0 && option.manualCount > 0) {
    return `${option.manualCount} occurrence${option.manualCount === 1 ? "" : "s"} need manual editing.`;
  }
  return `${option.changeCount} ${noun} in the document${manual}.`;
}

function previewFor(
  summary: VariantGroupSummary,
  optionId: string,
  occurrences: readonly VariantOccurrence[],
): () => Promise<ChangePreview> {
  return async () => {
    const result = buildResolution(summary, optionId, occurrences);
    const firstFinding = result.findings[0];
    if (firstFinding !== undefined) {
      const range = firstFinding.range;
      const more = result.findings.length > 1 ? ` and ${result.findings.length - 1} more` : "";
      const manual =
        result.manual.length > 0 ? `; ${result.manual.length} need manual editing` : "";
      return {
        before: firstFinding.actual ?? firstFinding.evidence,
        after: firstFinding.expected ?? "",
        note: `Location: ${locationLabel(range.start, range.end)}${more}${manual}`,
      };
    }
    const firstManual = result.manual[0];
    if (firstManual !== undefined) {
      return {
        before: firstManual.before,
        after: "(edit by hand)",
        note: `Location: ${locationLabel(firstManual.location.documentStart, firstManual.location.documentEnd)}; ${firstManual.reason}`,
      };
    }
    return { before: "", after: "", note: "This choice changes nothing in the document." };
  };
}

function manualFor(
  summary: VariantGroupSummary,
  option: VariantGroupSummary["resolutions"][number],
  occurrences: readonly VariantOccurrence[],
): ManualEdit[] | undefined {
  if (!option.available || option.id === "update_profile" || option.manualCount === 0) {
    return undefined;
  }
  const manual = buildResolution(summary, option.id, occurrences).manual;
  if (manual.length === 0) return undefined;
  return manual.map((edit) => ({
    before: edit.before,
    location: locationLabel(edit.location.documentStart, edit.location.documentEnd),
    reason: edit.reason,
  }));
}

/** Preselect only a safe mixed group whose profile expects one form. */
export function preselectedOptionId(summary: VariantGroupSummary): string | null {
  if (!summary.safeOneClick || summary.status !== "mixed") return null;
  if (summary.profileExpectation.mode !== "single") return null;
  const option = summary.resolutions.find((entry) => entry.id === "follow_profile");
  return option?.available === true ? option.id : null;
}

export function resolutionsFor(
  summary: VariantGroupSummary,
  occurrences: readonly VariantOccurrence[],
  actions: StyleGroupItemActions,
): ResolutionOption[] {
  const preselected = preselectedOptionId(summary);
  const options: ResolutionOption[] = summary.resolutions.map((option) => {
    const manual = manualFor(summary, option, occurrences);
    const profileUnavailable =
      option.id === "update_profile" && option.available && actions.updateProfile === undefined;
    const enabled = option.available && !profileUnavailable;
    const disabledReason = !option.available
      ? (option.unavailableReason ?? "This choice is unavailable.")
      : profileUnavailable
        ? UPDATE_PROFILE_VIEW_UNAVAILABLE
        : undefined;
    return {
      id: `${STYLE_GROUP_RESOLUTION_IDS.optionPrefix}${option.id}`,
      kind: option.id === "update_profile" ? "updateStandard" : "apply",
      label: option.label,
      description: describeOption(option),
      enabled,
      ...(disabledReason === undefined ? {} : { disabledReason }),
      ...(option.id !== "update_profile"
        ? { preview: previewFor(summary, option.id, occurrences) }
        : {}),
      choice: true,
      ...(manual === undefined ? {} : { manual }),
      ...(option.id === preselected && enabled ? { preselected: true, oneClick: true } : {}),
    } satisfies ResolutionOption;
  });
  options.push(
    {
      id: STYLE_GROUP_RESOLUTION_IDS.goTo,
      kind: "edit",
      label: "Go to",
      description: "Move to the first occurrence in the document.",
      ...(actions.goToOccurrence === undefined
        ? { enabled: false, disabledReason: "Going to the passage is not available in this view." }
        : { enabled: true }),
    },
    {
      id: STYLE_GROUP_RESOLUTION_IDS.skip,
      kind: "acknowledge",
      label: "Acknowledge and skip",
      description: "Mark this group as seen and leave it unchanged.",
      ...(actions.skipGroup === undefined
        ? { enabled: false, disabledReason: "Acknowledging is not available in this view." }
        : { enabled: true }),
    },
    {
      id: STYLE_GROUP_RESOLUTION_IDS.ignore,
      kind: "notIssue",
      label: "Not an issue",
      description: "Dismiss this group for this document.",
      ...(actions.ignoreGroup === undefined
        ? { enabled: false, disabledReason: "Dismissing is not available in this view." }
        : { enabled: true }),
    },
    {
      id: STYLE_GROUP_RESOLUTION_IDS.next,
      kind: "decide",
      label: "Next",
      description: "Move to the next group.",
      ...(actions.nextGroup === undefined
        ? {
            enabled: false,
            disabledReason: "Moving to the next group is not available in this view.",
          }
        : { enabled: true }),
    },
  );
  return options;
}
