/**
 * Shared fixtures for Style group decision-card tests (Batch 23).
 *
 * Kept here rather than inline so the presenter and card test files stay under
 * the 500-line test cap.
 */
import {
  DeterministicReviewReportSchema,
  DeterministicReviewSummarySchema,
} from "../../src/analysis/deterministic/contracts";
import type { VariantGroupSummary, VariantOccurrence } from "../../src/rules/variants";

export function option(
  id: string,
  label: string,
  changeCount: number,
  available = true,
  manualCount = 0,
  unavailableReason?: string,
): VariantGroupSummary["resolutions"][number] {
  return {
    id,
    label,
    changeCount,
    manualCount,
    available,
    ...(unavailableReason === undefined ? {} : { unavailableReason }),
  };
}

export function summary(overrides: Partial<VariantGroupSummary> = {}): VariantGroupSummary {
  return {
    groupKey: "typography:double-quotes",
    family: "typography",
    label: "Double quotation marks",
    forms: [
      { formId: "straight", label: "Straight", count: 2, share: 2 / 3, example: '"' },
      { formId: "curly", label: "Curly", count: 1, share: 1 / 3, example: "\u201c" },
    ],
    dominant: "straight",
    otherCount: 0,
    profileExpectation: { mode: "silent" },
    status: "mixed",
    nonExemptCount: 3,
    exemptCount: 0,
    resolutions: [
      option(
        "follow_profile",
        "Match your profile",
        0,
        false,
        0,
        "The profile does not name one expected form",
      ),
      option("follow_document", "Change 1 occurrence to match the document", 1),
      option(
        "update_profile",
        "Update your profile to match the document",
        0,
        false,
        0,
        "The profile cannot express this preference yet",
      ),
    ],
    safeOneClick: false,
    ...overrides,
  };
}

export function occurrencesFor(
  summaryValue: VariantGroupSummary,
  forms: readonly [formId: string, count: number][],
): VariantOccurrence[] {
  const result: VariantOccurrence[] = [];
  let offset = 0;
  forms.forEach(([formId, count]) => {
    Array.from({ length: count }).forEach(() => {
      const text = formId === "straight" ? '"' : formId === "curly" ? "\u201c" : formId;
      result.push({
        nodeId: `node-${result.length}`,
        nodeStart: 0,
        nodeEnd: text.length,
        documentStart: offset,
        documentEnd: offset + text.length,
        text,
        formId,
        groupKey: summaryValue.groupKey,
        family: summaryValue.family,
        ...(offset > 0 ? { prevChar: "a" } : {}),
      });
      offset += text.length + 1;
    });
  });
  return result;
}

export function reportWith(
  groups: readonly VariantGroupSummary[],
  variantOccurrences: readonly VariantOccurrence[],
) {
  return DeterministicReviewReportSchema.parse({
    reviewType: "deterministic",
    documentIdentity: {
      documentId: "doc-1",
      documentVersion: "v1",
      contentHash: "hash-1",
      structuralHash: "struct-1",
    },
    profileId: "00000000-0000-4000-8000-000000000001",
    profileRevision: 1,
    variantGroups: groups,
    variantOccurrences,
    coverage: { coverageFingerprint: "fp-1", complete: true },
    summary: DeterministicReviewSummarySchema.parse({}),
  });
}
