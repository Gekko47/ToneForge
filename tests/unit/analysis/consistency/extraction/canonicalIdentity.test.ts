import { describe, expect, it } from "vitest";
import {
  ExpertReportClaimSchema,
  type ExpertReportClaim,
} from "../../../../../src/analysis/consistency/contracts";
import { resolveCanonicalClaims } from "../../../../../src/analysis/consistency/extraction/globalResolver";
import { hashText } from "../../../../../src/shared/utils/text";

const TEXT = [
  "The Contractor was late on site.",
  "The Employer changed the design.",
  "Acme Limited revised programme P-001.",
].join("\n\n");
const QUOTES = ["was late on site", "changed the design", "revised programme P-001"];

/** One claim from one separately read section. */
function from(section: number, overrides: Record<string, unknown>): ExpertReportClaim {
  const exactText = QUOTES[section] ?? "";
  const startOffset = TEXT.indexOf(exactText);
  return ExpertReportClaimSchema.parse({
    id: `provisional-${section}`,
    reviewSessionId: "session",
    claimClass: "FACT_ASSERTION",
    predicate: { text: exactText },
    speaker: { id: "expert", name: "The Expert" },
    polarity: "positive",
    evidence: {
      documentId: "doc",
      sectionPath: [],
      paragraphId: `p-${section}-0`,
      startOffset,
      endOffset: startOffset + exactText.length,
      exactText,
      evidenceHash: hashText(exactText),
    },
    extraction: {
      modelId: "m",
      pass: "local",
      batchId: `batch-${section}`,
      extractedAt: "2026-01-01T00:00:00.000Z",
    },
    ...overrides,
  });
}

const resolve = (...claims: ExpertReportClaim[]) =>
  resolveCanonicalClaims({ documentId: "doc", text: TEXT, claims }).claims;

describe("identity across separately read sections", () => {
  it("keeps two parties apart when both sections call theirs P1", () => {
    const [first, second] = resolve(
      from(0, { attributedTo: { id: "P1", name: "The Contractor" }, subjectIds: ["P1"] }),
      from(1, { attributedTo: { id: "P1", name: "The Employer" }, subjectIds: ["P1"] }),
    );
    expect(first?.attributedTo?.id).toBe("party-the-contractor");
    expect(second?.attributedTo?.id).toBe("party-the-employer");
    expect(first?.subjectIds).toEqual(["party-the-contractor"]);
    expect(second?.subjectIds).toEqual(["party-the-employer"]);
  });

  it("does not join parties through a shared descriptive id either", () => {
    const [first, second] = resolve(
      from(0, { attributedTo: { id: "main-party", name: "The Contractor" } }),
      from(1, { attributedTo: { id: "main-party", name: "The Employer" } }),
    );
    expect(first?.attributedTo?.id).not.toBe(second?.attributedTo?.id);
  });

  it("joins one party written with and without its article, and Ltd with Limited", () => {
    const names = ["The Contractor", "contractor", "Acme Ltd.", "Acme Limited"];
    const ids = names.map((name, index) => {
      const claims = names.map((other, section) =>
        from(section % 3, {
          id: `c-${section}`,
          predicate: { text: other },
          attributedTo: { id: `x${section}`, name: other },
          extraction: {
            modelId: "m",
            pass: "local",
            batchId: `batch-${section}`,
            extractedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
      );
      return (
        resolve(...claims).find((claim) => claim.predicate.text === name)?.attributedTo?.id ?? index
      );
    });
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).toBe(ids[3]);
    expect(ids[0]).not.toBe(ids[2]);
  });

  it("keeps a made-up code inside its section and joins words and real codes", () => {
    const [first, second] = resolve(
      from(0, { eventIds: ["E1", "handover"], programmeIds: ["P-001"], objectIds: ["1"] }),
      from(1, { eventIds: ["E1", "handover"], programmeIds: ["P-001"], objectIds: ["1"] }),
    );
    expect(first?.eventIds[0]).not.toBe(second?.eventIds[0]);
    expect(first?.eventIds[1]).toBe(second?.eventIds[1]);
    expect(first?.programmeIds).toEqual(second?.programmeIds);
    expect(first?.objectIds).not.toEqual(second?.objectIds);
  });

  it("joins a made-up code within one section", () => {
    const [first, second] = resolve(
      from(0, { eventIds: ["E1"] }),
      from(1, {
        eventIds: ["E1"],
        extraction: {
          modelId: "m",
          pass: "local",
          batchId: "batch-0",
          extractedAt: "2026-01-01T00:00:00.000Z",
        },
      }),
    );
    expect(first?.eventIds).toEqual(second?.eventIds);
  });

  it("follows a descriptive party id into a section that does not introduce the party", () => {
    const [first, second] = resolve(
      from(0, { attributedTo: { id: "the-builder", name: "The Contractor" } }),
      from(1, { subjectIds: ["the-builder"] }),
    );
    expect(second?.subjectIds).toEqual([first?.attributedTo?.id]);
  });
});
