/**
 * The extraction prompt (original §7).
 *
 * The General LLM structures the report in two passes; this is
 * the Pass A prompt. It is strict: the model must return the
 * extraction schema and nothing else, and it must follow the
 * ten prompt rules. ToneForge owns identity and evidence
 * provenance — the model never assigns ids, offsets, or hashes;
 * it quotes, and ToneForge locates the quote in the document.
 *
 * Like every prompt builder in the add-in, the builder is
 * gated: raw document text must not leave the add-in without
 * the run's explicit opt-out (D13), so the check is the first
 * statement and it throws before a prompt string exists.
 */

import { z } from "zod";
import {
  AdoptionStatusSchema,
  AssertionStrengthSchema,
  ClaimClassSchema,
  ClaimModalitySchema,
  ClaimScopeKindSchema,
  ClaimScopeSchema,
  ClaimValueSchema,
  CausationContextSchema,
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
} from "../contracts";
import { DOCUMENT_DATA_RULE, documentData } from "../../../shared/utils/documentData";
import { ClaimLinkTypeSchema } from "../contracts/claimLinks";
import type { ExtractionBatch } from "./batch";

/** The declared field names of one Zod object schema, in schema order. */
function fieldNames(schema: { readonly shape: Record<string, unknown> }): string {
  return Object.keys(schema.shape).join(", ");
}

export interface ExtractionPromptOptions {
  includeRawText: boolean;
}

/**
 * The evidence the model quotes: the paragraph a claim comes
 * from and the exact text of the claim within it. The model
 * cannot know character offsets or hashes, so it quotes and
 * ToneForge resolves the quote to a proven anchor.
 */
export const RawEvidenceSchema = z.object({
  paragraphId: z.string().trim().min(1),
  exactText: z.string().trim().min(1),
});

export type RawEvidence = z.infer<typeof RawEvidenceSchema>;

/**
 * One claim as the model returns it.
 *
 * This is the claim schema minus what ToneForge owns: no `id`,
 * no `reviewSessionId`, no `extraction` metadata, and evidence
 * as a quote rather than a resolved anchor. Every facet is
 * optional, because a facet the document does not settle is
 * unknown — the model is told to omit it rather than guess.
 */
export const RawExtractedClaimSchema = z.object({
  claimClass: ClaimClassSchema,
  predicate: z.string().trim().min(1),
  speaker: PartyRefSchema,
  attributedTo: PartyRefSchema.optional(),
  adoptionStatus: AdoptionStatusSchema.optional(),
  polarity: z.enum(["positive", "negative"]),
  subjectIds: z.array(z.string().trim()).optional(),
  objectIds: z.array(z.string().trim()).optional(),
  workItemIds: z.array(z.string().trim()).optional(),
  eventIds: z.array(z.string().trim()).optional(),
  programmeIds: z.array(z.string().trim()).optional(),
  programme: ProgrammeContextSchema.optional(),
  documentRefIds: z.array(z.string().trim()).optional(),
  temporal: TemporalContextSchema.optional(),
  values: z.array(ClaimValueSchema).optional(),
  scope: ClaimScopeSchema.optional(),
  delay: DelayContextSchema.optional(),
  quantum: QuantumContextSchema.optional(),
  causation: CausationContextSchema.optional(),
  responsibility: ResponsibilityContextSchema.optional(),
  contractualBasis: z.array(ContractualBasisSchema).optional(),
  modality: ClaimModalitySchema.optional(),
  qualifiers: z.array(QualifierSchema).optional(),
  assertionStrength: AssertionStrengthSchema.optional(),
  scenario: ScenarioContextSchema.optional(),
  evidence: RawEvidenceSchema,
  /** A label for this claim, so other claims in the batch can link to it. */
  ref: z.string().trim().min(1).optional(),
  /** Lenient on purpose: an unknown type is dropped and counted, not fatal. */
  links: z.array(z.object({ type: z.string(), target: z.string() })).optional(),
});

export type RawExtractedClaim = z.infer<typeof RawExtractedClaimSchema>;

/** The strict response shape: claims, and nothing else. */
export const ExtractionResponseSchema = z.object({
  claims: z.array(RawExtractedClaimSchema),
  /** What the section says it will do or answer, when it says so. */
  sectionPromise: z.string().trim().min(1).max(300).optional(),
  /** Each thing the section says the expert was asked to answer or advise on. */
  questions: z.array(RawEvidenceSchema).optional(),
});

export type ExtractionResponse = z.infer<typeof ExtractionResponseSchema>;

/**
 * The ten prompt rules (original §7), as instructions. They are
 * the extraction contract: atomic propositions, exact
 * attribution, expert-versus-reported separation, scenario
 * separation, modality, programme revision and data date,
 * delay and quantum basis, exact evidence, unknown rather than
 * guessing, and no unsupported facts.
 */
const PROMPT_RULES = [
  "1. State one atomic proposition per claim: no compound sentences, no two facts in one claim.",
  "2. Attribute every claim exactly: name the party the text names as the source, and the party it is attributed to when they differ.",
  "3. Separate the expert's own opinions and conclusions from reported party positions and quoted sources.",
  "4. Keep scenarios separate: a figure stated under one scenario is never merged with the same figure under another.",
  "5. Mark the modality of every claim: assertion, obligation, permission, prohibition, forecast, hypothetical, or unknown.",
  "6. Where the section measures against a programme, record the programme revision and the data date of each figure.",
  "7. Where the section states a delay or a sum of money, record the basis of every delay and every quantum figure.",
  "8. Quote the exact evidence for every claim, and name the paragraph it comes from.",
  "9. Leave a facet unknown rather than guessing at it.",
  "10. Assert no fact the text does not support.",
] as const;

/**
 * Build the Pass A extraction prompt for one batch.
 *
 * The prompt carries the section hierarchy, the stable
 * paragraph ids, the paragraph text, and the strict response
 * schema. The model is told the enum vocabularies so it cannot
 * invent values, and told that ToneForge assigns ids, offsets,
 * and hashes after validation.
 */
export function buildExtractionPrompt(
  batch: ExtractionBatch,
  opts: ExtractionPromptOptions = { includeRawText: false },
): string {
  if (opts.includeRawText !== true) {
    throw new Error(
      "buildExtractionPrompt requires includeRawText: true — raw document text must not leave the add-in without explicit user opt-in",
    );
  }
  const partyFields = fieldNames(PartyRefSchema);
  const dateFields = fieldNames(DateValueSchema);
  return [
    "You are extracting structured claims from one section of an expert report prepared for legal proceedings.",
    DOCUMENT_DATA_RULE,
    "",
    "Follow these ten rules exactly:",
    ...PROMPT_RULES,
    "",
    'Return a JSON object with the key "claims", whose value is an array of claim objects.',
    'You may add "sectionPromise": one sentence saying what this section states it will do or',
    "answer. Omit it when the heading and opening sentences promise nothing.",
    'You may add "questions": an array of { paragraphId, exactText }, one for each question the section says the',
    "expert was asked to answer or advise on. Omit it when the section does not say. A question the expert asks",
    "in passing is not one of them.",
    "Each claim object may have only these keys:",
    `- claimClass (required): one of ${ClaimClassSchema.options.join(", ")}`,
    "- predicate (required): the claim as one atomic proposition, a string",
    `- speaker (required): { ${partyFields} } — the party the text names as the source`,
    `- attributedTo (optional): { ${partyFields} } — the party the claim is about, when different from the speaker`,
    `- adoptionStatus (optional): one of ${AdoptionStatusSchema.options.join(", ")} — omit when undetermined`,
    '- polarity (required): "positive" or "negative"',
    "- subjectIds, objectIds, workItemIds, eventIds, programmeIds, documentRefIds (optional): arrays of strings — omit when there are none",
    "- programme (optional): { type, identifier?, title?, revision?, statusDate?, dataDate?, source? } — the programme the claim is measured against; type is one of " +
      ProgrammeTypeSchema.options.join(", ") +
      `; each date is { ${dateFields} }`,
    `- temporal (optional): { ${fieldNames(TemporalContextSchema)} } — each date is { ${dateFields} }`,
    `- values (optional): an array of { ${fieldNames(ClaimValueSchema)} }`,
    `- scope (optional): { kind, description? } — kind is one of ${ClaimScopeKindSchema.options.join(", ")}`,
    `- delay (optional): { ${fieldNames(DelayContextSchema)} }; analysisWindow is { start?, end? } with dates { ${dateFields} }`,
    `- quantum (optional): { ${fieldNames(QuantumContextSchema)} }; basis is one of ${QuantumBasisSchema.options.join(", ")}; baseDate is { ${dateFields} }; valuationPeriod is { start?, end? } with dates { ${dateFields} }`,
    "Use programme, delay and quantum only where the section itself deals with a programme, a delay or money. Omit them otherwise.",
    `- causation (optional): { ${fieldNames(CausationContextSchema)} }`,
    `- responsibility (optional): { ${fieldNames(ResponsibilityContextSchema)} }; party is { ${partyFields} }`,
    `- contractualBasis (optional): an array of { ${fieldNames(ContractualBasisSchema)} }`,
    `- modality (optional): one of ${ClaimModalitySchema.options.join(", ")}`,
    "- qualifiers (optional): an array of { text, kind? }",
    `- assertionStrength (optional): one of ${AssertionStrengthSchema.options.join(", ")}`,
    `- scenario (optional): { type, description?, owner? }; type is one of ${ScenarioTypeSchema.options.join(", ")}; owner is { ${partyFields} }`,
    "- evidence (required): { paragraphId, exactText } — the paragraph the claim comes from and the exact quoted text",
    "- ref (optional): a short label for this claim, unique in this response",
    `- links (optional): an array of { type, target } — target is another claim's ref in this response; type is one of ${ClaimLinkTypeSchema.options.join(", ")}. State a link only when the text itself makes it`,
    "",
    "Do not invent ids, offsets, or hashes: ToneForge assigns them after validation.",
    "Return the JSON object and nothing else — no prose before or after it.",
    "",
    "The section, with its title, the headings above it, and its paragraphs:",
    documentData({
      section: batch.sectionTitle || "(opening text)",
      ...(batch.continued === true ? { continued: true } : {}),
      path: batch.sectionPath,
      paragraphs: batch.paragraphs.map(({ paragraphId, text }) => ({ paragraphId, text })),
    }),
  ].join("\n");
}
