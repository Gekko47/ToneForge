import { describe, expect, it } from "vitest";
import type { ExpertReportClaim } from "../../../../src/analysis/consistency/contracts";
import { retrieveCandidates } from "../../../../src/analysis/consistency/candidates";
import { buildIndices } from "../../../../src/analysis/consistency/indices";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
} from "../../../../src/analysis/consistency/normalisation";
import { anchorFor, claim } from "../../../fixtures/consistencyClaims";

/** Normalise, index, and run retrieval with what each section says it will do. */
function retrieve(claims: ExpertReportClaim[], sectionPromises: Record<string, string> = {}) {
  const indices = buildIndices(normaliseClaims(claims));
  const aliases = buildAliasIndex(collectAliasEntries(claims));
  return retrieveCandidates({ indices, aliases, maxPerSubject: 400, sectionPromises });
}

/** The one candidate C9 retrieved. */
function only(result: ReturnType<typeof retrieve>, checkId: string) {
  const candidates = result.candidates.filter((candidate) => candidate.checkId === checkId);
  expect(candidates).toHaveLength(1);
  return candidates[0];
}

describe("C9 section promise retrieval", () => {
  it("retrieves a section and the content indexed under it", () => {
    const result = retrieve(
      [
        claim({
          id: "s-1",
          predicate: { text: "the works were delayed" },
        }),
        claim({
          id: "s-2",
          predicate: { text: "the works suffered disruption" },
        }),
      ],
      { Programme: "This section reviews the works." },
    );
    expect(result.perCheck.C9).toBe(1);
    const candidate = only(result, "C9");
    // The subject is the section, not a claim pair.
    expect(candidate?.subject).toEqual({
      kind: "section",
      heading: "Programme",
      promise: "This section reviews the works.",
    });
    expect(candidate?.claimIds).toEqual(["s-1", "s-2"]);
  });

  it("keys a section by its full heading path", () => {
    const result = retrieve(
      [
        claim({
          id: "s-1",
          predicate: { text: "the works were delayed" },
          evidence: {
            documentId: "doc-fixture",
            sectionPath: ["Programme", "Delay"],
            paragraphId: "p-1",
            startOffset: 0,
            endOffset: 1,
            exactText: "x",
            evidenceHash: "hash",
          },
        }),
      ],
      { "Programme > Delay": "This section measures the delay." },
    );
    expect(result.perCheck.C9).toBe(1);
    const candidate = only(result, "C9");
    expect(candidate?.subject).toEqual({
      kind: "section",
      heading: "Programme > Delay",
      promise: "This section measures the delay.",
    });
  });

  it("asks nothing about a section that states no aim", () => {
    expect(retrieve([claim({ id: "s-1" })]).perCheck.C9).toBe(0);
  });

  it("does not emit a section candidate for opening text with no heading", () => {
    const result = retrieve([
      claim({
        id: "s-1",
        predicate: { text: "the works were delayed" },
        evidence: { ...anchorFor("a six-week delay"), sectionPath: [] },
      }),
      claim({
        id: "s-2",
        predicate: { text: "the works suffered disruption" },
        evidence: { ...anchorFor("a six-week delay"), sectionPath: [] },
      }),
    ]);
    expect(result.perCheck.C9).toBe(0);
  });
});
