/**
 * Document style summary rows and copy for Style group decisions (Batch 23).
 *
 * Pure presentation helpers: no rule engine, no store and no UI import. The
 * summary sorts non-consistent rows first and states what the document uses and
 * what the profile expects in plain language.
 */
import type { DeterministicReviewReport } from "../../../analysis/deterministic/contracts";
import type {
  ExemptionReason,
  VariantGroupStatus,
  VariantGroupSummary,
  VariantOccurrence,
  VariantProfileExpectation,
} from "../../../rules/variants";

export const TRACKED_OFF_CONFIRMATION =
  "Tracked editing is off, so Word's undo is not guaranteed. Apply these changes anyway?";

export const UPDATE_PROFILE_LABEL = "Update your profile to match the document";
export const UPDATE_PROFILE_VIEW_UNAVAILABLE =
  "Updating your profile is not available in this view.";
export const UPDATE_PROFILE_CONFIRMATION_TITLE = "Update your profile?";
export const UPDATE_PROFILE_CONFIRMATION_MESSAGE =
  "Your profile will adopt this document's convention. No document text will change.";
export const UPDATE_PROFILE_SUCCESS = "Profile updated to match the document.";
export const UPDATE_PROFILE_FAILURE = "The profile could not be updated.";

export const trackedOffConfirmation = (trackedEditingEnabled: boolean): string | null =>
  trackedEditingEnabled ? null : TRACKED_OFF_CONFIRMATION;

export function styleGroupToast(changedCount: number): string {
  const noun = changedCount === 1 ? "occurrence" : "occurrences";
  return `Changed ${changedCount} ${noun} (tracked). Review in Word's Review tab`;
}

export const VARIANT_STATUS_LABELS: Readonly<Record<VariantGroupStatus, string>> = {
  consistent: "Consistent",
  mixed: "Mixed",
  profile_conflict: "Conflicts with profile",
  no_dominant: "No dominant style",
};

const EXEMPTION_LABELS: Readonly<Record<ExemptionReason, string>> = {
  protected: "in protected text",
  configuredException: "in configured exceptions",
  quoted: "inside quotations",
  url: "in URLs",
  email: "in email addresses",
  code: "in code-like text",
  properName: "as proper names",
};

export interface StyleSummaryRow {
  readonly groupKey: string;
  readonly label: string;
  readonly status: VariantGroupStatus;
  readonly statusLabel: string;
  readonly documentSummary: string;
  readonly profileSummary: string;
  readonly consistent: boolean;
  readonly updateProfile?:
    | {
        readonly available: boolean;
        readonly unavailableReason?: string;
      }
    | undefined;
}

export function locationLabel(start: number, end: number): string {
  return `Characters ${start + 1}–${end}`;
}

export function formLabel(summary: VariantGroupSummary, formId: string): string {
  return summary.forms.find((form) => form.formId === formId)?.label ?? formId;
}

export function groupOccurrences(
  summary: VariantGroupSummary,
  occurrences: readonly VariantOccurrence[],
): VariantOccurrence[] {
  return occurrences.filter(
    (occurrence) =>
      occurrence.groupKey === summary.groupKey && occurrence.family === summary.family,
  );
}

export function profileExpectationSentence(summary: VariantGroupSummary): string {
  const expectation: VariantProfileExpectation = summary.profileExpectation;
  if (expectation.mode === "silent") return "Your profile sets no preference.";
  if (expectation.mode === "single") {
    return `Your profile expects ${formLabel(summary, expectation.formId)}.`;
  }
  const labels = expectation.formIds.map((formId) => formLabel(summary, formId));
  return `Your profile accepts ${labels.join(" or ")}.`;
}

export function documentSentence(summary: VariantGroupSummary): string {
  const total = summary.nonExemptCount;
  if (total === 0) return "No occurrences were checked.";
  const dominant = summary.forms.find((form) => form.formId === summary.dominant);
  if (dominant !== undefined) {
    const share = Math.round((dominant.count / total) * 100);
    return `The document uses ${dominant.label}: ${dominant.count} of ${total}, ${share}%.`;
  }
  const shown = summary.forms
    .slice(0, 2)
    .map((form) => `${form.label} ${form.count} of ${total}`)
    .join("; ");
  return shown.length > 0 ? `The document has no single dominant form (${shown}).` : "";
}

export function formsSentence(summary: VariantGroupSummary): string {
  if (summary.forms.length === 0) return "";
  const forms = summary.forms
    .map(
      (form) =>
        `${form.label} ${form.count} (${Math.round(form.share * 100)}%), e.g. "${form.example}"`,
    )
    .join("; ");
  const other = summary.otherCount > 0 ? `; ${summary.otherCount} more in other forms` : "";
  return `Forms: ${forms}${other}.`;
}

export function exemptSummaryFor(
  summary: VariantGroupSummary,
  occurrences: readonly VariantOccurrence[],
): string {
  const counts = new Map<ExemptionReason, number>();
  groupOccurrences(summary, occurrences).forEach((occurrence) => {
    if (occurrence.exempt === undefined) return;
    counts.set(occurrence.exempt, (counts.get(occurrence.exempt) ?? 0) + 1);
  });
  if (counts.size === 0) return "";
  const phrases = [...counts.entries()].map(([reason, count]) => {
    const noun = count === 1 ? "use" : "uses";
    return `${count} ${noun} ${EXEMPTION_LABELS[reason]}`;
  });
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const verb = total === 1 ? "was" : "were";
  return `${phrases.join(", ")} ${verb} not checked.`;
}

export function orderSummaryRows(rows: readonly StyleSummaryRow[]): StyleSummaryRow[] {
  return [...rows].sort((left, right) => Number(left.consistent) - Number(right.consistent));
}

export function buildStyleSummaryRows(
  report: Pick<DeterministicReviewReport, "variantGroups">,
): StyleSummaryRow[] {
  return orderSummaryRows(
    report.variantGroups.map((summary) => {
      const update = summary.resolutions.find((option) => option.id === "update_profile");
      return {
        groupKey: summary.groupKey,
        label: summary.label,
        status: summary.status,
        statusLabel: VARIANT_STATUS_LABELS[summary.status],
        documentSummary: documentSentence(summary),
        profileSummary: profileExpectationSentence(summary),
        consistent: summary.status === "consistent",
        ...(update === undefined
          ? {}
          : {
              updateProfile: {
                available: update.available,
                ...(update.unavailableReason === undefined
                  ? {}
                  : { unavailableReason: update.unavailableReason }),
              },
            }),
      };
    }),
  );
}
