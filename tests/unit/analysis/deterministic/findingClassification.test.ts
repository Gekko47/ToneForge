import { describe, expect, it } from "vitest";

import {
  classificationOf,
  DeterministicFindingSchema,
  type DeterministicFinding,
} from "../../../../src/analysis/deterministic/contracts";
import {
  groupFindings,
  summarize,
} from "../../../../src/analysis/deterministic/deterministicReviewEngine";

function finding(id: string, deterministic?: Record<string, unknown>): DeterministicFinding {
  return DeterministicFindingSchema.parse({
    id,
    kind: "deterministic",
    category: "language.variant.serialComma",
    range: { start: 0, end: 2, unit: "character" },
    message: "An occurrence.",
    severity: "warning",
    confidence: 1,
    ruleId: "language/variantSerialComma",
    ...(deterministic === undefined ? {} : { deterministic }),
  });
}

describe("deterministic finding classification", () => {
  it("reads absent classification metadata as a policy violation", () => {
    expect(classificationOf(finding("11111111-1111-4111-8111-111111111111"))).toBe(
      "policy_violation",
    );
    expect(
      classificationOf(
        finding("22222222-2222-4222-8222-222222222222", {
          profilePath: "typography.emDash",
        }),
      ),
    ).toBe("policy_violation");
  });

  it("stores classification, group and related keys in metadata", () => {
    const parsed = finding("33333333-3333-4333-8333-333333333333", {
      profilePath: "variants.punctuation.serialComma",
      classification: "internal_inconsistency",
      groupKey: "serialComma|a,b,c",
      relatedKey: "serialComma|a,b,c,and",
    });

    expect(classificationOf(parsed)).toBe("internal_inconsistency");
    expect(parsed.deterministic?.groupKey).toBe("serialComma|a,b,c");
    expect(parsed.deterministic?.relatedKey).toBe("serialComma|a,b,c,and");
  });

  it("rejects an unknown classification value", () => {
    const result = DeterministicFindingSchema.safeParse({
      id: "44444444-4444-4444-8444-444444444444",
      kind: "deterministic",
      category: "language.variant.serialComma",
      range: { start: 0, end: 2, unit: "character" },
      message: "An occurrence.",
      severity: "warning",
      confidence: 1,
      deterministic: {
        profilePath: "variants.punctuation.serialComma",
        classification: "probably_wrong",
      },
    });

    expect(result.success).toBe(false);
  });

  it("counts each classification in the review summary", () => {
    const summary = summarize([
      finding("11111111-1111-4111-8111-111111111111"),
      finding("22222222-2222-4222-8222-222222222222", {
        profilePath: "variants.punctuation.serialComma",
        classification: "internal_inconsistency",
      }),
      finding("33333333-3333-4333-8333-333333333333", {
        profilePath: "variants.punctuation.serialComma",
        classification: "possible_inconsistency",
      }),
    ]);

    expect(summary.byClassification).toEqual({
      policy_violation: 1,
      internal_inconsistency: 1,
      possible_inconsistency: 1,
    });
  });
});

describe("group batch approval by classification", () => {
  it("allows an exact shared batch key for internal inconsistencies", () => {
    const groups = groupFindings(
      [
        finding("11111111-1111-4111-8111-111111111111", {
          profilePath: "variants.punctuation.serialComma",
          classification: "internal_inconsistency",
          safeBatchKey: "serialComma",
        }),
        finding("22222222-2222-4222-8222-222222222222", {
          profilePath: "variants.punctuation.serialComma",
          classification: "internal_inconsistency",
          safeBatchKey: "serialComma",
        }),
      ],
      new Set(),
    );

    expect(groups[0]?.safeBatchApproval).toBe(true);
  });

  it("never batch-approves possible inconsistencies, even a single occurrence", () => {
    const multiple = groupFindings(
      [
        finding("11111111-1111-4111-8111-111111111111", {
          profilePath: "variants.punctuation.serialComma",
          classification: "possible_inconsistency",
          safeBatchKey: "serialComma",
        }),
        finding("22222222-2222-4222-8222-222222222222", {
          profilePath: "variants.punctuation.serialComma",
          classification: "possible_inconsistency",
          safeBatchKey: "serialComma",
        }),
      ],
      new Set(),
    );
    const single = groupFindings(
      [
        finding("33333333-3333-4333-8333-333333333333", {
          profilePath: "variants.punctuation.serialComma",
          classification: "possible_inconsistency",
          safeBatchKey: "serialComma",
        }),
      ],
      new Set(),
    );

    expect(multiple[0]?.safeBatchApproval).toBe(false);
    expect(multiple[0]?.batchRefusalReason).toMatch(/possible/i);
    expect(single[0]?.safeBatchApproval).toBe(false);
    expect(single[0]?.batchRefusalReason).toMatch(/possible/i);
  });
});
