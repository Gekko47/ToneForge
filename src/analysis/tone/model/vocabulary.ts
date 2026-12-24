/**
 * The closed vocabulary the profiling model may answer with (decisions Part B,
 * Table C). One table drives both the prompt and the response parser, so the
 * two cannot drift. Every field may also be answered `unknown`.
 */
import { SECTION_FUNCTIONS } from "../../structure/types";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ObservedFieldId } from "../contracts/observedFields";
import { OBSERVED_STANCES } from "../contracts/stance";

export interface ModelField {
  /** Short key used inside the dimension object. */
  readonly key: string;
  readonly field: ObservedFieldId;
  /** Allowed strings, or `boolean`. */
  readonly values: readonly string[] | "boolean";
  /** Maximum answers when the field accepts a list. */
  readonly max?: number;
}

const list = (source: string): readonly string[] => Object.freeze(source.split(" "));

function field(key: string, id: ObservedFieldId, values: string | "boolean"): ModelField {
  return { key, field: id, values: values === "boolean" ? "boolean" : list(values) };
}

export const MODEL_VOCABULARY: Readonly<Partial<Record<ToneDimensionId, readonly ModelField[]>>> =
  Object.freeze({
    T1: [{ key: "stance", field: "tone.stance", values: OBSERVED_STANCES, max: 2 }],
    T4: [
      field(
        "primary",
        "register.primary",
        "plain professional technical expert academic legal-technical",
      ),
    ],
    T5: [
      field("strength", "assertionStyle.strength", "categorical qualified conditional provisional"),
      field("ordering", "assertionStyle.ordering", "evidence-first conclusion-first interleaved"),
      field("directness", "assertionStyle.directness", "direct measured indirect"),
    ],
    T6: [
      field("frequency", "qualificationStyle.frequency", "rare occasional frequent"),
      field("conditionals", "qualificationStyle.conditionals", "boolean"),
      field("strength", "qualificationStyle.strength", "light moderate heavy"),
      field("exceptions", "qualificationStyle.exceptions", "none inline dedicated"),
    ],
    T7: [
      field("recordFirst", "evidenceFraming.recordFirst", "boolean"),
      field("attribution", "evidenceFraming.attribution", "none occasional systematic"),
      field("quotation", "evidenceFraming.quotation", "rare selective frequent"),
      field("explicitReferences", "evidenceFraming.explicitReferences", "boolean"),
      field(
        "progression",
        "evidenceFraming.progression",
        "source-analysis-conclusion claim-evidence narrative",
      ),
    ],
    T8: [
      field(
        "incompleteEvidence",
        "uncertaintyStyle.incompleteEvidence",
        "stated implied suppressed",
      ),
      field(
        "confidenceLanguage",
        "uncertaintyStyle.confidenceLanguage",
        "explicit implicit absent",
      ),
      field("modality", "uncertaintyStyle.modality", "frequent occasional rare"),
      field("avoidsUnsupportedCertainty", "uncertaintyStyle.avoidsUnsupportedCertainty", "boolean"),
    ],
    T9: [
      field("actorNaming", "agency.actorNaming", "named role impersonal mixed"),
      field("attributionPrecision", "agency.attributionPrecision", "exact general unspecified"),
    ],
    T10: [
      field("density", "technicality.density", "low medium high"),
      field("explainsTerms", "technicality.explainsTerms", "boolean"),
      field(
        "abbreviationTendency",
        "technicality.abbreviationTendency",
        "none first-use permissive",
      ),
    ],
    T12: [
      field(
        "function",
        "paragraphArchitecture.function",
        "topic evidence analysis conclusion mixed",
      ),
      field(
        "ordering",
        "paragraphArchitecture.ordering",
        "topic-evidence-conclusion conclusion-evidence chronological comparative",
      ),
      field("propositions", "paragraphArchitecture.propositions", "single multiple"),
    ],
    T14: [
      field(
        "style",
        "rhetoricalStyle",
        "direct-analytical narrative forensic comparative argumentative explanatory",
      ),
    ],
    T16: [
      field("form", "conclusionStyle.form", "concise qualified recap opinion none"),
      field("avoidsRepetition", "conclusionStyle.avoidsRepetition", "boolean"),
    ],
  });

/** T16 is asked about, and accepted from, these sections only. */
export const CONCLUSION_SECTION_FUNCTIONS: ReadonlySet<string> = new Set([
  "executive_summary",
  "conclusions",
  "recommendations",
]);

export const MODEL_SECTION_FUNCTIONS: readonly string[] = SECTION_FUNCTIONS.filter(
  (value) => value !== "unknown",
);
