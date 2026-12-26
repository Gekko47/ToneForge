import { describe, expect, it } from "vitest";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction/batch";
import {
  buildExtractionPrompt,
  ExtractionResponseSchema,
} from "../../../../../src/analysis/consistency/extraction/prompt";
import {
  AdoptionStatusSchema,
  AssertionStrengthSchema,
  CausationContextSchema,
  ClaimClassSchema,
  ClaimModalitySchema,
  ClaimScopeKindSchema,
  ClaimScopeSchema,
  ClaimValueSchema,
  ContractualBasisSchema,
  DateValueSchema,
  DelayContextSchema,
  PartyRefSchema,
  ProgrammeContextSchema,
  ProgrammeTypeSchema,
  QualifierSchema,
  QuantumBasisSchema,
  QuantumContextSchema,
  ResponsibilityContextSchema,
  ScenarioContextSchema,
  ScenarioTypeSchema,
  TemporalContextSchema,
  type ConsistencyDocument,
} from "../../../../../src/analysis/consistency/contracts";
import { sentSection } from "../../../../helpers/promptData";

/**
 * R2 prompt tests: the prompt is gated on the raw-text
 * opt-in, encodes the ten extraction rules, declares the
 * strict response schema, and carries the batch's section
 * hierarchy and paragraph ids.
 */
const DOCUMENT: ConsistencyDocument = {
  revision: "doc-prompt",
  text: "## Programme\n\nThe contractor reported a six-week delay.",
  sections: ["Programme"],
};

function firstBatch() {
  const batches = buildExtractionBatches(DOCUMENT);
  const first = batches[0];
  if (first === undefined) {
    throw new Error("the fixture document has no batches");
  }
  return first;
}

describe("the extraction prompt", () => {
  it("refuses to build without the raw-text opt-in", () => {
    expect(() => buildExtractionPrompt(firstBatch())).toThrow(/includeRawText: true/);
    expect(() =>
      buildExtractionPrompt(firstBatch(), { includeRawText: "yes" as unknown as boolean }),
    ).toThrow(/includeRawText: true/);
  });

  it("encodes the ten prompt rules", () => {
    const prompt = buildExtractionPrompt(firstBatch(), {
      includeRawText: true,
    });
    expect(prompt).toContain("atomic proposition");
    expect(prompt).toContain("Attribute every claim exactly");
    expect(prompt).toContain("reported party positions");
    expect(prompt).toContain("scenarios separate");
    expect(prompt).toContain("modality");
    expect(prompt).toContain("programme revision");
    expect(prompt).toContain("basis of every delay");
    expect(prompt).toContain("exact evidence");
    expect(prompt).toContain("unknown rather than guessing");
    expect(prompt).toContain("no fact the text does not support");
  });

  it("fits any expert report, and asks for delay and money terms only where they are used", () => {
    const prompt = buildExtractionPrompt(firstBatch(), { includeRawText: true });
    expect(prompt).toContain("an expert report prepared for legal proceedings");
    expect(prompt).not.toContain("construction");
    expect(prompt).toContain("Where the section measures against a programme");
    expect(prompt).toContain("Where the section states a delay or a sum of money");
    expect(prompt).toContain("Use programme, delay and quantum only where the section itself");
  });

  it("carries the section hierarchy and the stable paragraph ids", () => {
    const prompt = buildExtractionPrompt(firstBatch(), {
      includeRawText: true,
    });
    expect(sentSection(prompt)).toEqual({
      section: "Programme",
      path: ["Programme"],
      paragraphs: [{ paragraphId: "p-1-0", text: "The contractor reported a six-week delay." }],
    });
  });

  it("declares the claim class vocabulary so the model cannot invent values", () => {
    const prompt = buildExtractionPrompt(firstBatch(), {
      includeRawText: true,
    });
    expect(prompt).toContain("FACT_ASSERTION");
    expect(prompt).toContain("REFERENCE");
    expect(prompt).toContain("reported_party_position");
  });

  it("declares every nested facet key and enum vocabulary required by the response schema", () => {
    const prompt = buildExtractionPrompt(firstBatch(), {
      includeRawText: true,
    });
    const enumSchemas = [
      ClaimClassSchema,
      AdoptionStatusSchema,
      ScenarioTypeSchema,
      ProgrammeTypeSchema,
      QuantumBasisSchema,
      ClaimScopeKindSchema,
      ClaimModalitySchema,
      AssertionStrengthSchema,
    ];
    enumSchemas.forEach((schema) => {
      schema.options.forEach((value) => expect(prompt).toContain(value));
    });
    const objectSchemas = [
      PartyRefSchema,
      DateValueSchema,
      TemporalContextSchema,
      ClaimValueSchema,
      ClaimScopeSchema,
      DelayContextSchema,
      QuantumContextSchema,
      CausationContextSchema,
      ResponsibilityContextSchema,
      ContractualBasisSchema,
      QualifierSchema,
      ScenarioContextSchema,
      ProgrammeContextSchema,
    ];
    objectSchemas.forEach((schema) => {
      Object.keys(schema.shape).forEach((field) => expect(prompt).toContain(field));
    });
    const dateFields = Object.keys(DateValueSchema.shape).join(", ");
    expect(prompt).toContain("polarity");
    expect(prompt).toContain("analysisWindow");
    expect(prompt).toContain("start?, end?");
    expect(prompt).toContain(`baseDate is { ${dateFields} }`);
    expect(prompt).toContain(`valuationPeriod is { start?, end? } with dates { ${dateFields} }`);
  });

  it("tells the model that ToneForge assigns ids, offsets, and hashes", () => {
    const prompt = buildExtractionPrompt(firstBatch(), {
      includeRawText: true,
    });
    expect(prompt).toContain(
      "Do not invent ids, offsets, or hashes: ToneForge assigns them after validation.",
    );
  });

  it("names the opening section when the batch has no title", () => {
    const batches = buildExtractionBatches({
      revision: "doc-prompt",
      text: "Opening text.",
      sections: [],
    });
    const opening = batches[0];
    if (opening === undefined) {
      throw new Error("the opening document has no batches");
    }
    const prompt = buildExtractionPrompt(opening, { includeRawText: true });
    expect(sentSection(prompt)).toMatchObject({ section: "(opening text)", path: [] });
  });
});

describe("the extraction response schema", () => {
  it("parses a minimal raw claim", () => {
    const parsed = ExtractionResponseSchema.parse({
      claims: [
        {
          claimClass: "FACT_ASSERTION",
          predicate: "the contractor reported a delay",
          speaker: { id: "party-1", name: "The Contractor" },
          polarity: "positive",
          evidence: { paragraphId: "p-1-0", exactText: "a delay" },
        },
      ],
    });
    expect(parsed.claims[0]?.claimClass).toBe("FACT_ASSERTION");
    expect(parsed.claims[0]?.evidence.paragraphId).toBe("p-1-0");
  });

  it("rejects an unknown claim class", () => {
    expect(() =>
      ExtractionResponseSchema.parse({
        claims: [
          {
            claimClass: "OPINION",
            predicate: "a claim",
            speaker: { id: "party-1", name: "The Contractor" },
            polarity: "positive",
            evidence: { paragraphId: "p-1-0", exactText: "a delay" },
          },
        ],
      }),
    ).toThrow();
  });

  it("rejects a claim without evidence", () => {
    expect(() =>
      ExtractionResponseSchema.parse({
        claims: [
          {
            claimClass: "FACT_ASSERTION",
            predicate: "a claim",
            speaker: { id: "party-1", name: "The Contractor" },
            polarity: "positive",
          },
        ],
      }),
    ).toThrow();
  });

  it("rejects an empty evidence quote", () => {
    expect(() =>
      ExtractionResponseSchema.parse({
        claims: [
          {
            claimClass: "FACT_ASSERTION",
            predicate: "a claim",
            speaker: { id: "party-1", name: "The Contractor" },
            polarity: "positive",
            evidence: { paragraphId: "p-1-0", exactText: "   " },
          },
        ],
      }),
    ).toThrow();
  });

  it("strips keys the schema does not declare", () => {
    const parsed = ExtractionResponseSchema.parse({
      claims: [
        {
          claimClass: "FACT_ASSERTION",
          predicate: "a claim",
          speaker: { id: "party-1", name: "The Contractor" },
          polarity: "positive",
          evidence: { paragraphId: "p-1-0", exactText: "a delay" },
          invented: true,
        },
      ],
    });
    expect(parsed.claims[0]).not.toHaveProperty("invented");
  });

  it("accepts a claim with every optional facet populated", () => {
    const parsed = ExtractionResponseSchema.parse({
      claims: [
        {
          claimClass: "FACT_ASSERTION",
          predicate: "a claim",
          speaker: { id: "party-1", name: "The Contractor" },
          attributedTo: { id: "party-2", name: "The Employer" },
          adoptionStatus: "reported_party_position",
          polarity: "negative",
          subjectIds: ["subject-1"],
          programme: {
            type: "accepted_baseline",
            identifier: "P-001",
            revision: "Rev C",
            dataDate: { raw: "1 April 2026", coarse: false },
          },
          temporal: {
            eventDate: { raw: "1 April 2026", iso: "2026-04-01" },
          },
          values: [{ raw: "1,250,000 USD", normalized: 1250000, currency: "USD" }],
          scope: { kind: "universal" },
          delay: { durationText: "six weeks", durationDays: 42 },
          quantum: { amount: 1250000, currency: "USD", basis: "nominal" },
          causation: { assertedCause: "the delay", assertedEffect: "the loss" },
          responsibility: {
            party: { id: "party-2", name: "The Employer" },
            allocation: "fully",
          },
          contractualBasis: [{ reference: "clause 12.3" }],
          modality: "assertion",
          qualifiers: [{ text: "approximately" }],
          assertionStrength: "definitive",
          scenario: { type: "primary" },
          evidence: { paragraphId: "p-1-0", exactText: "a delay" },
        },
      ],
    });
    expect(parsed.claims[0]?.delay?.durationDays).toBe(42);
    expect(parsed.claims[0]?.quantum?.basis).toBe("nominal");
    expect(parsed.claims[0]?.programme?.type).toBe("accepted_baseline");
    expect(parsed.claims[0]?.programme?.revision).toBe("Rev C");
  });
});
