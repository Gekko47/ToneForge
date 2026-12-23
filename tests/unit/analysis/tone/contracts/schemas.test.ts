import { describe, expect, it } from "vitest";

import {
  SegmentObservationSchema,
  ToneBaselineSchema,
  ToneIssueSchema,
  ToneReportSchema,
  ToneReviewRequestSchema,
} from "../../../../../src/analysis/tone/contracts";

const EVIDENCE = {
  segmentId: "segment-1",
  documentStart: 10,
  documentEnd: 42,
  analysisTextStart: 10,
  analysisTextEnd: 42,
  excerpt: "The same opinion depends on three assumptions.",
};

const ISSUE = {
  id: "issue-1",
  dimension: "T6",
  subcategory: "summary-vs-detail consistency",
  classification: "internal_departure",
  severity: "high",
  confidence: "moderate",
  baseline: {
    origin: "inferred",
    label: "Qualified analysis in the rest of the document",
  },
  observed: {
    label: "Unqualified statement in the summary",
    sectionId: "section-1",
    sectionFunction: "executive_summary",
  },
  evidence: [EVIDENCE],
  comparisonEvidence: [],
  comparedWith: "document",
  explanation: "The summary states an opinion without the caveats recorded in the analysis.",
  caveats: ["short segment"],
  adjudication: { status: "confirmed", reason: "The difference is unexplained." },
  presentation: {
    headline: "The summary states this more firmly than the detailed analysis.",
    description: "The summary omits limitations that section 5.2 states.",
    whyItMatters: "A reader of the summary may take the opinion as more certain than supported.",
    reviewPrompts: [
      "Should the summary carry the same caveat?",
      "Is the qualification intentionally omitted for brevity?",
    ],
    source: "template",
  },
  relatedIssueIds: [],
};

describe("ToneReviewRequestSchema", () => {
  it("requires both consent gates and round-trips", () => {
    const request = {
      toneReviewConsent: true,
      allowUnredacted: true,
      scope: "quick",
      overlay: { profile: false },
    };
    const parsed = ToneReviewRequestSchema.parse(request);
    expect(parsed).toEqual(request);
    expect(ToneReviewRequestSchema.parse(parsed)).toEqual(parsed);

    expect(
      ToneReviewRequestSchema.parse({
        ...request,
        scope: "full",
        presetId: "expert_report",
        overlay: { profile: true },
      }),
    ).toMatchObject({ scope: "full", presetId: "expert_report", overlay: { profile: true } });
  });

  it("rejects missing or false consent and a false run confirmation", () => {
    const base = {
      toneReviewConsent: true,
      allowUnredacted: true,
      scope: "quick",
      overlay: { profile: false },
    };

    expect(ToneReviewRequestSchema.safeParse(base).success).toBe(true);
    expect(
      ToneReviewRequestSchema.safeParse({ ...base, toneReviewConsent: undefined }).success,
    ).toBe(false);
    expect(ToneReviewRequestSchema.safeParse({ ...base, toneReviewConsent: false }).success).toBe(
      false,
    );
    expect(ToneReviewRequestSchema.safeParse({ ...base, allowUnredacted: undefined }).success).toBe(
      false,
    );
    expect(ToneReviewRequestSchema.safeParse({ ...base, allowUnredacted: false }).success).toBe(
      false,
    );
  });

  it("rejects a baselineMode field", () => {
    const result = ToneReviewRequestSchema.safeParse({
      toneReviewConsent: true,
      allowUnredacted: true,
      scope: "quick",
      overlay: { profile: false },
      baselineMode: "inferred",
    });
    expect(result.success).toBe(false);
  });
});

describe("ToneIssueSchema", () => {
  it("round-trips a complete issue and its nested spans", () => {
    const parsed = ToneIssueSchema.parse(ISSUE);
    expect(parsed.comparedWith).toBe("document");
    expect(ToneIssueSchema.parse(parsed)).toEqual(parsed);
  });

  it("rejects replacement-quote phrasing in the explanation", () => {
    const phrases = [
      'Use "this" instead.',
      'Replace the old phrase with "this".',
      'Change the wording to "this".',
    ];

    phrases.forEach((explanation) => {
      const result = ToneIssueSchema.safeParse({ ...ISSUE, explanation });
      expect(result.success).toBe(false);
    });
  });

  it("rejects an unknown classification value", () => {
    expect(
      ToneIssueSchema.safeParse({ ...ISSUE, classification: "policy_violation" }).success,
    ).toBe(false);
  });

  it("rejects expected and correctionAvailable fields", () => {
    expect(ToneIssueSchema.safeParse({ ...ISSUE, expected: "replacement" }).success).toBe(false);
    expect(ToneIssueSchema.safeParse({ ...ISSUE, correctionAvailable: true }).success).toBe(false);
  });

  it("defaults empty optional arrays and preserves comparison provenance", () => {
    const parsed = ToneIssueSchema.parse({
      ...ISSUE,
      comparisonEvidence: undefined,
      caveats: undefined,
      relatedIssueIds: undefined,
      comparedWith: "profile",
    });
    expect(parsed.comparisonEvidence).toEqual([]);
    expect(parsed.caveats).toEqual([]);
    expect(parsed.relatedIssueIds).toEqual([]);
    expect(parsed.comparedWith).toBe("profile");
  });
});

describe("Observation and report contracts", () => {
  it("round-trips a segment observation with mapped evidence", () => {
    const observation = {
      segmentId: "segment-1",
      sectionId: "section-1",
      sectionFunction: "analysis",
      textHash: "hash-1",
      dimensions: [
        {
          dimension: "T6",
          values: [{ field: "qualificationStyle.frequency", value: "occasional" }],
          applicable: true,
          origin: "hybrid",
          confidence: "moderate",
          evidence: [
            {
              segmentId: "segment-1",
              start: 0,
              end: 12,
              excerpt: "It may depend",
            },
          ],
        },
      ],
      unparseable: false,
    };
    const parsed = SegmentObservationSchema.parse(observation);
    expect(SegmentObservationSchema.parse(parsed)).toEqual(parsed);
  });

  it("round-trips a ToneReport and defaults coverage and summary counters", () => {
    const report = {
      revision: "revision-1",
      baseline: {
        mode: "inferred",
        origin: "inferred",
        perDimension: { T6: "inferred", T1: "profile" },
      },
      sections: [
        {
          id: "section-1",
          heading: "Executive Summary",
          level: 1,
          path: ["Executive Summary"],
          function: "executive_summary",
          functionOrigin: "heading",
        },
      ],
      coverage: {
        complete: true,
        eligibleCharacters: 100,
        excludedCharacters: 20,
        segmentsProfiled: 2,
        noDominantBaseline: ["T16"],
      },
      issues: [ISSUE],
      summary: {
        total: 1,
        byDimension: { T6: 1 },
        bySeverity: { high: 1, medium: 0, low: 0, informational: 0 },
        byClassification: {
          profile_departure: 0,
          internal_departure: 1,
          possible_departure: 0,
          intentional_or_expected: 0,
        },
      },
      limits: { maxSegments: 120, sampling: true },
    };

    const parsed = ToneReportSchema.parse(report);
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.coverage.segmentsSampled).toBe(0);
    expect(parsed.coverage.edgePairCoverageLimited).toBe(false);
    expect(ToneReportSchema.parse(parsed)).toEqual(parsed);
  });

  it("rejects an unknown per-dimension baseline key", () => {
    const result = ToneBaselineSchema.safeParse({
      mode: "inferred",
      origin: "inferred",
      perDimension: { T17: "inferred" },
    });
    expect(result.success).toBe(false);
  });
});
