/**
 * Resolution options for Style group decision cards (Batch 23).
 *
 * Builds the count-bearing choices, lazy previews and manual edit lists from
 * the pure resolution builder. The preselection rule lives here: a safe
 * group whose profile expects one form preselects its profile-following choice.
 */
import {
  buildResolution,
  type VariantGroupSummary,
  type VariantOccurrence,
} from "../../../rules/variants";
import type { ChangePreview, ManualEdit, ResolutionOption } from "../resolutions";
import { formLabel } from "./styleGroupSummary";

/** A canonical profile patch proposed by `update_profile`. */
export interface ProfileAdoptionPatch {
  readonly path: readonly string[];
  readonly value: unknown;
  readonly add?: true;
}

export const STYLE_GROUP_RESOLUTION_IDS = {
  optionPrefix: "style-group-option:",
  goTo: "style-group-go-to",
  skip: "style-group-skip",
  ignore: "style-group-ignore",
} as const;

export interface StyleGroupItemActions {
  applyChoice?: (group: VariantGroupSummary, optionId: string) => void | Promise<void>;
  updateProfile?: (group: VariantGroupSummary, patch: ProfileAdoptionPatch) => void | Promise<void>;
  goToOccurrence?: (group: VariantGroupSummary, occurrence: VariantOccurrence) => void;
  skipGroup?: (group: VariantGroupSummary) => void;
  ignoreGroup?: (group: VariantGroupSummary) => void;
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
      const more = result.findings.length > 1 ? ` and ${result.findings.length - 1} more` : "";
      const manual =
        result.manual.length > 0 ? `; ${result.manual.length} need manual editing` : "";
      return {
        before: firstFinding.actual ?? firstFinding.evidence,
        after: firstFinding.expected ?? "",
        note: `First of the places to change${more}${manual}.`,
      };
    }
    const firstManual = result.manual[0];
    if (firstManual !== undefined) {
      return {
        before: firstManual.before,
        after: "(edit by hand)",
        note: firstManual.reason,
      };
    }
    return { before: "", after: "", note: "This choice changes nothing in the document." };
  };
}

function manualFor(
  summary: VariantGroupSummary,
  option: SummaryOption,
  occurrences: readonly VariantOccurrence[],
  passageOf: (documentStart: number) => number | undefined,
): ManualEdit[] | undefined {
  if (!option.available || option.manualCount === 0) return undefined;
  const manual = buildResolution(summary, option.id, occurrences).manual;
  if (manual.length === 0) return undefined;
  return manual.map((edit) => {
    const passage = passageOf(edit.location.documentStart);
    return {
      before: edit.before,
      location: "In the text",
      ...(passage === undefined ? {} : { passage }),
      reason: edit.reason,
    };
  });
}

/**
 * One press where the profile names the form and every place can be changed exactly. That
 * the document leans the other way is what the finding is for, and the button says how
 * many places it changes.
 */
export function preselectedOptionId(summary: VariantGroupSummary): string | null {
  if (!summary.safeOneClick) return null;
  if (summary.status !== "mixed" && summary.status !== "profile_conflict") return null;
  if (summary.profileExpectation.mode !== "single") return null;
  const option = summary.resolutions.find((entry) => entry.id === "follow_profile");
  return option?.available === true ? option.id : null;
}

type SummaryOption = VariantGroupSummary["resolutions"][number];

/** The form an option would leave in the document. */
export function targetFormOf(summary: VariantGroupSummary, optionId: string): string | undefined {
  if (optionId.startsWith("adopt_form:")) return optionId.slice("adopt_form:".length);
  if (optionId === "follow_document") return summary.dominant ?? undefined;
  if (optionId !== "follow_profile") return undefined;
  const expectation = summary.profileExpectation;
  return expectation.mode === "single" ? expectation.formId : undefined;
}

/** One option per form, at most four, following the profile before the rest. */
function formOptions(summary: VariantGroupSummary): SummaryOption[] {
  const seen = new Set<string>();
  return summary.resolutions
    .filter((option) => option.id !== "update_profile")
    .filter((option) => {
      const form = targetFormOf(summary, option.id) ?? option.id;
      if (seen.has(form)) return false;
      seen.add(form);
      return true;
    })
    .slice(0, 4);
}

function changeOption(
  summary: VariantGroupSummary,
  option: SummaryOption,
  occurrences: readonly VariantOccurrence[],
  passageOf: (documentStart: number) => number | undefined,
): ResolutionOption {
  const manual = manualFor(summary, option, occurrences, passageOf);
  const formId = targetFormOf(summary, option.id);
  const form = formId === undefined ? undefined : formLabel(summary, formId);
  const changes = option.available
    ? buildResolution(summary, option.id, occurrences).findings.flatMap((finding) => {
        const passage = passageOf(finding.range.start);
        return passage === undefined
          ? []
          : [{ before: finding.evidence, after: finding.expected ?? "", passage }];
      })
    : [];
  const count = option.changeCount;
  const unchangeable = option.available && count === 0;
  return {
    id: `${STYLE_GROUP_RESOLUTION_IDS.optionPrefix}${option.id}`,
    kind: "apply",
    label: option.label,
    description: describeOption(option),
    shortLabel:
      form === undefined
        ? `Change ${count} ${count === 1 ? "place" : "places"}`
        : `Change ${count} to ${form}`,
    ...(form === undefined ? {} : { formLabel: form }),
    changeCount: count,
    changes,
    enabled: option.available && !unchangeable,
    ...(!option.available
      ? { disabledReason: option.unavailableReason ?? "This choice is unavailable." }
      : unchangeable
        ? { disabledReason: describeOption(option) }
        : {}),
    preview: previewFor(summary, option.id, occurrences),
    ...(manual === undefined ? {} : { manual }),
  };
}

function updateProfileOption(option: SummaryOption): ResolutionOption {
  const enabled = option.available;
  const reason = option.unavailableReason ?? "This choice is unavailable.";
  return {
    id: `${STYLE_GROUP_RESOLUTION_IDS.optionPrefix}${option.id}`,
    kind: "updateStandard",
    label: option.label,
    description: describeOption(option),
    placement: "about",
    enabled,
    ...(enabled ? {} : { disabledReason: reason }),
  };
}

export interface GroupOptionsInput {
  readonly summary: VariantGroupSummary;
  readonly occurrences: readonly VariantOccurrence[];
  readonly actions: StyleGroupItemActions;
  /** Where each quoted passage starts, in the order the item quotes them. */
  readonly passageStarts: readonly number[];
}

export function resolutionsFor({
  summary,
  occurrences,
  actions,
  passageStarts,
}: GroupOptionsInput): ResolutionOption[] {
  const passageOf = (start: number): number | undefined => {
    const index = passageStarts.indexOf(start);
    return index < 0 ? undefined : index;
  };
  const preselected = preselectedOptionId(summary);
  const forms = formOptions(summary);
  const chosen = forms.find((option) => option.id === preselected);
  const changeable = forms.some((option) => option.available && option.changeCount > 0);
  const apply: ResolutionOption[] = !changeable
    ? []
    : chosen !== undefined
      ? [
          {
            ...changeOption(summary, chosen, occurrences, passageOf),
            preselected: true,
            oneClick: true,
          },
        ]
      : // A choice that can do nothing is left out while another can be made.
        forms
          .filter((option) => option.available)
          .map((option) => ({
            ...changeOption(summary, option, occurrences, passageOf),
            choice: true,
          }));
  const goToAvailable = actions.goToOccurrence !== undefined;
  const goTo = (index: number, placement: "passage" | "decision"): ResolutionOption => ({
    id: `${STYLE_GROUP_RESOLUTION_IDS.goTo}:${index}`,
    kind: "edit",
    label: "Go to",
    description: "Move to this occurrence in the document.",
    placement,
    passage: index,
    ...(goToAvailable
      ? { enabled: true }
      : { enabled: false, disabledReason: "Going to the passage is not available in this view." }),
  });
  const quiet = (
    id: string,
    kind: ResolutionOption["kind"],
    label: string,
    description: string,
    available: boolean,
    reason: string,
  ): ResolutionOption => ({
    id,
    kind,
    label,
    description,
    placement: "quiet",
    ...(available ? { enabled: true } : { enabled: false, disabledReason: reason }),
  });
  // With nothing to apply, the places to edit by hand still have to be listed.
  const byHand = forms.find((option) => option.available && option.manualCount > 0);
  const manual =
    apply.length > 0 || byHand === undefined
      ? undefined
      : manualFor(summary, byHand, occurrences, passageOf);
  const update = summary.resolutions.find((option) => option.id === "update_profile");
  return [
    ...apply,
    // With nothing to apply, going to the first occurrence is the decision.
    ...passageStarts.map((_start, index) => {
      if (apply.length > 0 || index > 0) return goTo(index, "passage");
      return { ...goTo(index, "decision"), ...(manual === undefined ? {} : { manual }) };
    }),
    quiet(
      STYLE_GROUP_RESOLUTION_IDS.skip,
      "acknowledge",
      "Acknowledge and skip",
      "Mark this group as seen and leave it unchanged.",
      actions.skipGroup !== undefined,
      "Acknowledging is not available in this view.",
    ),
    quiet(
      STYLE_GROUP_RESOLUTION_IDS.ignore,
      "notIssue",
      "Not an issue",
      "Dismiss this group for this session.",
      actions.ignoreGroup !== undefined,
      "Dismissing is not available in this view.",
    ),
    ...(update === undefined || actions.updateProfile === undefined
      ? []
      : [updateProfileOption(update)]),
  ];
}
