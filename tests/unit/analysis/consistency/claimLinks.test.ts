import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import { remapLinks } from "../../../../src/analysis/consistency/contracts/claimLinks";
import { buildExtractionBatches } from "../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../src/analysis/consistency/extraction/batchExtractor";
import { buildExtractionPrompt } from "../../../../src/analysis/consistency/extraction/prompt";
import { resolveCanonicalClaims } from "../../../../src/analysis/consistency/extraction/globalResolver";
import { statement } from "../../../fixtures/consistencyExpert/kit";

const FINDING = "The crane was idle throughout March.";
const OPINION = "Crane shortage therefore drove the March delay.";
const TEXT = `## Report\n\n${FINDING}\n\n${OPINION}`;

async function extract(links: readonly { type: string; target: string }[]) {
  const claims = [
    { ...statement(FINDING, { predicate: "crane finding", ref: "f" }).claim },
    { ...statement(OPINION, { predicate: "cause of delay", links }).claim },
  ].map((claim, index) => ({
    ...claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: [FINDING, OPINION][index] },
  }));
  const batches = buildExtractionBatches({ revision: "r", text: TEXT, sections: ["Report"] });
  const result = await extractClaims(
    new MockAdapter({ responses: { Report: JSON.stringify({ claims }) } }),
    batches,
    { documentId: "r", text: TEXT, reviewSessionId: "r" },
  );
  const resolved = resolveCanonicalClaims({ documentId: "r", text: TEXT, claims: result.claims });
  return { result, resolved };
}

describe("claim links", () => {
  it("carries a stated link through to the final claim ids", async () => {
    const { result, resolved } = await extract([{ type: "derived_from", target: "f" }]);
    const [finding, opinion] = resolved.claims;
    expect(result.droppedLinks).toBeUndefined();
    expect(finding?.links).toBeUndefined();
    expect(opinion?.links).toEqual([{ type: "derived_from", targetClaimId: finding?.id }]);
  });

  it("drops and counts unknown types and dangling targets", async () => {
    const { result, resolved } = await extract([
      { type: "vibes_with", target: "f" },
      { type: "answers", target: "nobody" },
    ]);
    expect(result.droppedLinks).toBe(2);
    expect(resolved.claims.every((claim) => claim.links === undefined)).toBe(true);
  });

  it("removes a link whose target did not survive", () => {
    const claim = { id: "a", links: [{ type: "answers" as const, targetClaimId: "gone" }] };
    expect(remapLinks(claim, () => undefined)).toEqual({ id: "a" });
  });

  it("lists the vocabulary and the optional section promise in the prompt", () => {
    const [batch] = buildExtractionBatches({ revision: "r", text: TEXT, sections: ["Report"] });
    const prompt = buildExtractionPrompt(batch!, { includeRawText: true });
    expect(prompt).toContain("supported_by, derived_from, assumes");
    expect(prompt).toContain("sectionPromise");
  });
});
