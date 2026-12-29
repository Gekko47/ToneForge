/**
 * Which observations may be compared with what (Batch 39 / W4.7).
 *
 * Stable fields are compared across the whole document. Every other field is
 * compared only with sections of the same purpose, and conclusion style only
 * in summary, conclusion and recommendation sections.
 */
import type { SectionFunction } from "../../structure/types";
import { toneDimensionById, type ToneDimensionId } from "../contracts/dimensions";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import { CONCLUSION_SECTION_FUNCTIONS } from "../model/vocabulary";

export type ComparisonReference = "document" | "same_function";

/** Sections where a difference in these dimensions is part of the genre. */
export const EXPECTED_DEPARTURES: Readonly<
  Partial<Record<SectionFunction, readonly ToneDimensionId[]>>
> = {
  executive_summary: ["T11", "T12", "T16"],
  conclusions: ["T5", "T16"],
  recommendations: ["T1", "T5"],
  chronology: ["T7", "T14"],
  appendices: ["T10", "T11", "T12", "T13"],
  tables_data: ["T10", "T11", "T12", "T13"],
  references: ["T10", "T11", "T12", "T13"],
  limitations_assumptions: ["T6", "T8"],
  instructions: ["T2", "T14"],
  opinion: ["T2"],
};

interface OneWay {
  readonly ladder: readonly string[];
  /** +1 where more of it is usual, -1 where less is. */
  readonly usual: 1 | -1;
  readonly sections: ReadonlySet<SectionFunction>;
}

/** Differences the genre explains in one direction only; the other way is still a difference. */
const ONE_WAY: Readonly<Partial<Record<ObservedFieldId, OneWay>>> = {
  // A summary or conclusion restates what the body has already credited.
  "evidenceFraming.attribution": {
    ladder: ["none", "occasional", "systematic"],
    usual: -1,
    sections: new Set(["executive_summary", "conclusions"]),
  },
  // Findings and opinion are where the caveats belong.
  "qualificationStyle.frequency": {
    ladder: ["rare", "occasional", "frequent"],
    usual: 1,
    sections: new Set(["findings", "opinion"]),
  },
};

export function isUsualDirection(
  { field, value }: ObservedValue,
  baseline: unknown,
  fn: SectionFunction,
): boolean {
  const rule = ONE_WAY[field];
  if (rule === undefined || !rule.sections.has(fn)) return false;
  const from = rule.ladder.indexOf(String(baseline));
  const to = rule.ladder.indexOf(String(value));
  return from >= 0 && to >= 0 && Math.sign(to - from) === rule.usual;
}

/** Sections that set out facts, where "the slab was cast" is as usual as "I inspected". */
const FACTUAL_SECTIONS: ReadonlySet<SectionFunction> = new Set([
  "background",
  "chronology",
  "methodology",
  "evidence_considered",
  "analysis",
  "findings",
]);
const IMPERSONAL: Readonly<Partial<Record<ObservedFieldId, readonly unknown[]>>> = {
  "voice.person": ["impersonal", "third"],
  "voice.authorialPresence": ["absent", "restrained"],
};

/** An expert who writes "I" elsewhere is not inconsistent for leaving it out of the facts. */
export function isUsualVoice({ field, value }: ObservedValue, fn: SectionFunction): boolean {
  return FACTUAL_SECTIONS.has(fn) && IMPERSONAL[field]?.includes(value) === true;
}

/** `undefined` means the field is not compared in this kind of section. */
export function comparisonReference(
  field: ObservedFieldId,
  dimension: ToneDimensionId,
  sectionFunction: SectionFunction,
): ComparisonReference | undefined {
  if (dimension === "T16" && !CONCLUSION_SECTION_FUNCTIONS.has(sectionFunction)) return undefined;
  // Evaluative density varies with purpose, unlike the avoid-list it shares T15 with.
  const scope =
    field === "lexicalPreferences.evaluativeLanguage"
      ? "function-dependent"
      : toneDimensionById(dimension).scopeClass;
  if (scope === "stable") return "document";
  if (sectionFunction === "unknown" || sectionFunction === "mixed") return undefined;
  return "same_function";
}

type Subcategory = string | Readonly<Record<string, string>>;

const SUBCATEGORIES: Readonly<Partial<Record<ObservedFieldId, Subcategory>>> = {
  "tone.stance": {
    neutral_objective: "neutral/objective",
    analytical: "analytical",
    assertive: "assertive",
    cautious_reserved: "cautious/reserved",
    persuasive_advocacy: "persuasive/advocacy",
    advisory_recommendatory: "advisory/recommendatory",
    conversational_informal: "conversational/informal",
    critical_evaluative: "critical/evaluative",
    empathetic_supportive: "empathetic/supportive",
  },
  "voice.person": "impersonal/institutional",
  "voice.construction": "agent-suppressed passive",
  "voice.authorialPresence": "collective voice",
  "formality.label": "formal legal/technical constructions",
  "register.primary": {
    plain: "public",
    professional: "professional generalist",
    technical: "specialist",
    expert: "specialist",
    academic: "academic",
    "legal-technical": "legal/formal",
  },
  "assertionStyle.strength": {
    categorical: "definitive",
    qualified: "balanced",
    conditional: "possibility/hypothesis",
    provisional: "tentative inference",
  },
  "assertionStyle.ordering": "balanced",
  "assertionStyle.directness": "balanced",
  "qualificationStyle.frequency": "caveats",
  "qualificationStyle.conditionals": "conditionals",
  "qualificationStyle.strength": "limitations",
  "qualificationStyle.exceptions": "scope restrictions",
  "evidenceFraming.recordFirst": "inference",
  "evidenceFraming.attribution": "documentary",
  "evidenceFraming.quotation": "party/witness account",
  "evidenceFraming.explicitReferences": "documentary",
  "evidenceFraming.progression": "expert interpretation",
  "uncertaintyStyle.modality": "probability",
  "uncertaintyStyle.confidenceLanguage": "confidence language",
  "uncertaintyStyle.incompleteEvidence": "data limitations",
  "uncertaintyStyle.avoidsUnsupportedCertainty": "precision of confidence",
  "agency.actorNaming": "named vs unnamed actor",
  "agency.attributionPrecision": "explicit vs ambiguous responsibility",
  "technicality.density": "specialist density",
  "technicality.explainsTerms": "plain-language explanation",
  "technicality.abbreviationTendency": "acronyms in prose",
  "sentenceArchitecture.complexity": "simple vs complex",
  "sentenceArchitecture.targetWords": "length distribution",
  "sentenceArchitecture.sentenceVariability": "variety",
  "paragraphArchitecture.targetWords": "length/density",
  "paragraphArchitecture.function": "topic sentence",
  "paragraphArchitecture.ordering": "evidence-first",
  "paragraphArchitecture.propositions": "one vs multi-point",
  transitions: "section-purpose signposting",
  rhetoricalStyle: {
    "direct-analytical": "analytical",
    narrative: "narrative/chronological",
    forensic: "evidential",
    comparative: "comparative",
    argumentative: "argumentative",
    explanatory: "explanatory",
  },
  "lexicalPreferences.evaluativeLanguage": "evaluative adjectives/adverbs",
  "lexicalPreferences.toneAvoidHits": "preferred neutral terms",
  "conclusionStyle.form": "direct vs qualified",
  "conclusionStyle.avoidsRepetition": "summary-vs-detail consistency",
};

export function subcategoryFor(
  field: ObservedFieldId,
  dimension: ToneDimensionId,
  observed: ObservedValue["value"],
): string {
  const entry = SUBCATEGORIES[field];
  const named = typeof entry === "string" ? entry : entry?.[String(observed)];
  return named ?? toneDimensionById(dimension).subcategories[0] ?? dimension;
}
