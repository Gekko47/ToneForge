/**
 * Document style summary rows and copy for Style group decisions (Batch 23).
 *
 * Pure presentation helpers: no analysis engine, no store and no UI import. The
 * summary sorts non-consistent rows first and states what the document uses and
 * what the profile expects in plain language.
 */
import type { DeterministicReviewReport } from "../../../analysis/deterministic/contracts";
import { formLabelOf } from "../../../rules/variants";
import type {
  ExemptionReason,
  VariantGroupStatus,
  VariantGroupSummary,
  VariantOccurrence,
  VariantProfileExpectation,
} from "../../../rules/variants";

export const UPDATE_PROFILE_LABEL = "Update your profile to match the document";
export const UPDATE_PROFILE_CONFIRMATION_TITLE = "Update your profile?";
export const UPDATE_PROFILE_CONFIRMATION_MESSAGE =
  "Your profile will adopt this document's convention. No document text will change.";
export const UPDATE_PROFILE_SUCCESS = "Profile updated to match the document.";
export const UPDATE_PROFILE_FAILURE = "The profile could not be updated.";

/** The result line after a verified apply, and what the live region says. */
export function changedSentence(count: number): string {
  return `Changed ${count} ${count === 1 ? "place" : "places"}, tracked in Word.`;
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

export function formLabel(summary: VariantGroupSummary, formId: string): string {
  return (
    summary.forms.find((form) => form.formId === formId)?.label ?? formLabelOf(summary, formId)
  );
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
  if (summary.noProfile === true) return "";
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
    return `The document uses ${dominant.label}: ${dominant.count} of ${total}.`;
  }
  const shown = summary.forms
    .slice(0, 2)
    .map((form) => `${form.label} ${form.count} of ${total}`)
    .join("; ");
  return shown.length > 0 ? `The document mixes ${shown}.` : "";
}

/** Text that reads as words when shown on its own: "organise", "U.K.", "1,500". */
const WORDLIKE = /^[\p{L}\p{N}][\p{L}\p{N}\s.,'’:/-]{0,23}$/u;

/**
 * The finding's title: what is compared, then each form with its count. The document's
 * own words are shown when every form has some, because they say it best.
 */
export function groupHeadline(summary: VariantGroupSummary): string {
  const topic = (summary.label.split(/ \(|: /)[0] ?? summary.label).trim();
  const forms = summary.forms.filter((form) => form.count > 0);
  const samples = forms.map((form) => form.example.trim());
  const useSamples =
    samples.every((sample) => WORDLIKE.test(sample)) && new Set(samples).size === samples.length;
  const shown = forms
    .slice(0, 2)
    .map((form) => `${useSamples ? form.example.trim() : form.label} (${form.count})`);
  if (forms.length > 2) shown.push(`${forms.length - 2} more`);
  const expected = summary.profileExpectation;
  if (forms.length === 1 && expected.mode === "single" && expected.formId !== forms[0]?.formId) {
    shown.push(`your profile uses ${formLabel(summary, expected.formId)}`);
  }
  return `${topic}: ${shown.join(", ")}`;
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
