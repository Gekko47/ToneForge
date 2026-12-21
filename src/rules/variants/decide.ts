/**
 * Dominant-form decision (Batch 18 / D5, R §5.1.4).
 *
 * Exempt and unsupported occurrences never reach this function: the tally
 * excludes them from `forms`. A strict plurality is reported without a
 * threshold; a tie has no dominant form. Profile expectations are explicit and
 * typed, so silence is never inferred from a missing value.
 */
import type { VariantGroupStatus, VariantProfileExpectation } from "./types";

export interface VariantFormCountInput {
  readonly formId: string;
  readonly count: number;
}

export interface DecideGroupInput {
  readonly forms: readonly VariantFormCountInput[];
  readonly profileExpectation: VariantProfileExpectation;
}

export interface DecideGroupResult {
  readonly dominant: string | null;
  readonly status: VariantGroupStatus;
  readonly share: number;
  readonly dominantCount: number;
  readonly nonExemptCount: number;
}

function aggregateForms(
  forms: readonly VariantFormCountInput[],
): { formId: string; count: number }[] {
  const counts = new Map<string, number>();
  forms.forEach((form) => {
    if (form.count <= 0) return;
    counts.set(form.formId, (counts.get(form.formId) ?? 0) + form.count);
  });
  return [...counts.entries()].map(([formId, count]) => ({ formId, count }));
}

function statusForDominant(
  dominant: string,
  distinctForms: number,
  expectation: VariantProfileExpectation,
): VariantGroupStatus {
  if (expectation.mode === "single") {
    if (dominant !== expectation.formId) return "profile_conflict";
    return distinctForms > 1 ? "mixed" : "consistent";
  }
  if (expectation.mode === "one_of") {
    if (!expectation.formIds.includes(dominant)) return "profile_conflict";
    return distinctForms > 1 ? "mixed" : "consistent";
  }
  return distinctForms > 1 ? "mixed" : "consistent";
}

/** Return the dominant form, D5 status and dominant share for one group. */
export function decideGroup(input: DecideGroupInput): DecideGroupResult {
  const forms = aggregateForms(input.forms);
  const nonExemptCount = forms.reduce((sum, form) => sum + form.count, 0);
  if (nonExemptCount === 0 || forms.length === 0) {
    return {
      dominant: null,
      status: "consistent",
      share: 0,
      dominantCount: 0,
      nonExemptCount,
    };
  }
  const maxCount = forms.reduce((highest, form) => Math.max(highest, form.count), 0);
  const leaders = forms.filter((form) => form.count === maxCount);
  if (leaders.length !== 1) {
    return {
      dominant: null,
      status: "no_dominant",
      share: 0,
      dominantCount: maxCount,
      nonExemptCount,
    };
  }
  const leader = leaders[0];
  if (leader === undefined) {
    return {
      dominant: null,
      status: "no_dominant",
      share: 0,
      dominantCount: maxCount,
      nonExemptCount,
    };
  }
  return {
    dominant: leader.formId,
    status: statusForDominant(leader.formId, forms.length, input.profileExpectation),
    share: maxCount / nonExemptCount,
    dominantCount: maxCount,
    nonExemptCount,
  };
}
