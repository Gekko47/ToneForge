/**
 * The model response schema: strict keys, explicit nulls, and enum rejection.
 *
 * A schema that strips unknown keys turns a misspelled field into a legitimate
 * "nothing to change" answer; these tests pin the fail-closed response contract.
 */

import { describe, expect, it } from "vitest";

import { SemanticReviewResponseSchema } from "../../../../src/analysis/semantic/reviewSchema";

function validResponse(): Record<string, unknown> {
  return {
    assessment: {
      overallAlignment: "high",
      summary: "Close to the profile.",
      observations: [
        {
          dimension: "tone",
          alignment: "aligned",
          explanation: "Reads neutral.",
        },
      ],
    },
    proposedRevision: { original: "The text.", revised: "The restyled text." },
    meaningPreservation: {
      qualificationPreserved: true,
      attributionPreserved: true,
      causationPreserved: true,
      responsibilityPreserved: true,
      certaintyPreserved: true,
    },
    rationale: "Tightens the sentence.",
  };
}

describe("SemanticReviewResponseSchema", () => {
  it("accepts explicit null for every optional response field", () => {
    const response = validResponse();
    response.proposedRevision = null;
    response.meaningPreservation = null;
    response.rationale = null;
    const assessment = response.assessment as Record<string, unknown>;
    const observations = assessment.observations as Array<Record<string, unknown>>;
    observations[0]!.evidenceQuote = null;

    expect(SemanticReviewResponseSchema.safeParse(response).success).toBe(true);
  });

  it("rejects a misspelled proposedRevision key instead of stripping it", () => {
    const response = validResponse();
    delete response.proposedRevision;
    response.proposedRevisions = { original: "The text.", revised: "The restyled text." };

    expect(SemanticReviewResponseSchema.safeParse(response).success).toBe(false);
  });

  it("rejects unknown keys at each nested level", () => {
    const extraAssessment = validResponse();
    (extraAssessment.assessment as Record<string, unknown>).extra = true;

    const extraObservation = validResponse();
    (
      (extraObservation.assessment as Record<string, unknown>).observations as Array<
        Record<string, unknown>
      >
    )[0]!.confidence = 0.9;

    const extraRevision = validResponse();
    (extraRevision.proposedRevision as Record<string, unknown>).extra = true;

    const extraMeaning = validResponse();
    (extraMeaning.meaningPreservation as Record<string, unknown>).extra = true;

    [extraAssessment, extraObservation, extraRevision, extraMeaning].forEach((response) => {
      expect(SemanticReviewResponseSchema.safeParse(response).success).toBe(false);
    });
  });

  it("rejects invented enum values in the assessment", () => {
    const inventedDimension = validResponse();
    const dimensionAssessment = inventedDimension.assessment as Record<string, unknown>;
    const dimensionObservations = dimensionAssessment.observations as Array<
      Record<string, unknown>
    >;
    dimensionObservations[0]!.dimension = "invented";

    const inventedAlignment = validResponse();
    const alignmentAssessment = inventedAlignment.assessment as Record<string, unknown>;
    const alignmentObservations = alignmentAssessment.observations as Array<
      Record<string, unknown>
    >;
    alignmentObservations[0]!.alignment = "invented";

    const inventedOverall = validResponse();
    (inventedOverall.assessment as Record<string, unknown>).overallAlignment = "invented";

    [inventedDimension, inventedAlignment, inventedOverall].forEach((response) => {
      expect(SemanticReviewResponseSchema.safeParse(response).success).toBe(false);
    });
  });
});
