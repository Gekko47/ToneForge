/**
 * The Semantic Review prompt.
 *
 * **The consent gate is the first statement and it throws before a prompt string
 * exists.** No caller can build a prompt containing a selection and then decide
 * not to send it, and no caller can reach the provider directly from the engine
 * and skip this — the engine's only route to the network is through a builder
 * that refuses.
 *
 * Four instructions in here are doing real work, and each was written because the
 * alternative was observed:
 *
 * - **The revision must replace the whole selection.** The engine refuses a
 *   mismatch, but a prompt that does not say so produces one every few calls.
 * - **Copy the selection into `original` character for character.** The engine
 *   compares, so a paraphrase is a refusal — and the user sees "the model
 *   described the selection slightly differently" rather than a revision.
 * - **Report the five meaning flags honestly.** A model told to be cautious
 *   reports `false` on everything, which disables Apply for every paragraph; a
 *   model told nothing reports `true` on everything, which is the claim the local
 *   validator cannot check. The wording asks for the flags the revision
 *   actually bears in mind and tells it that the local checks run anyway, so it
 *   has no reason to over-report to look careful.
 * - **Show the JSON shape; do not describe it.** A schema described in prose gets
 *   the nested fields returned as strings: a small model answered with
 *   `observations`, `proposedRevision` and `meaningPreservation` all the wrong
 *   type, which is exactly the shape the prose listed and the types it never
 *   stated. A literal skeleton with `<...>` placeholders and an explicit type rule
 *   carries what prose cannot.
 */

import type { SemanticReviewRequest } from "./contracts";
import { DOCUMENT_DATA_RULE, documentData } from "../../shared/utils/documentData";
import { SEMANTIC_ENUM_OPTIONS } from "../../ai/prompts/profilePrompts";

/** Prompt version. Bump whenever the output contract changes. */
export const PROMPT_VERSION = 4;

/**
 * Appended to the prompt for one repair attempt after an unreadable answer.
 *
 * A second call rather than a re-ask of the same one, because a provider here
 * holds no memory of the first response and an instruction that assumed one
 * would be addressed to nobody. It restates the expectation without restating
 * the schema, which the original prompt above it still carries.
 */
export const REPAIR_INSTRUCTION =
  "\n\nYour previous answer to this request could not be read. Respond with ONLY a single" +
  " valid JSON object matching the schema above, with no markdown, no code fences and no" +
  " other text.";

export interface SemanticReviewPromptOptions {
  /** Explicit consent to send the selection to the provider. */
  includeRawText: boolean;
}

const DOMAIN_FRAMING: Readonly<Record<SemanticReviewRequest["domain"], string>> = {
  general:
    "The profile was learned from general business writing. Judge the selection against it, " +
    "not against any convention about technical prose.",
  constructionExpert:
    "The profile was learned from expert construction and engineering reporting. In that " +
    "register an explicit causal claim, a named party, a reference, and a figure are the " +
    "substance of a paragraph rather than decoration, and removing a hedge can reverse what " +
    "the paragraph claims even when every fact is untouched.",
};

/**
 * The sixteen semantic dimensions, in the order the editor groups them.
 * Exported so the prompt and the schema agree on the set.
 */
export { SEMANTIC_DIMENSIONS as SEMANTIC_DIMENSIONS_LIST } from "../../core/domain/SemanticStyleProfile";

/** The tone reference, carried as document data. */
function referenceLines(target: SemanticReviewRequest["alignmentTarget"]): readonly string[] {
  if (target === undefined) return [];
  return [
    "",
    "Match the tone of this reference; do not change facts, numbers, names or qualifications.",
    documentData(target),
  ];
}

/**
 * The allowed values for each dimension's enum fields, so the model can choose
 * from the list rather than inventing values that fail schema validation.
 */
export function buildSemanticReviewPrompt(
  request: SemanticReviewRequest,
  opts: SemanticReviewPromptOptions = { includeRawText: false },
): string {
  if (opts.includeRawText !== true) {
    throw new Error(
      "buildSemanticReviewPrompt requires includeRawText: true — raw document text must not leave the add-in without explicit user opt-in",
    );
  }

  return [
    `<!-- prompt-version: ${PROMPT_VERSION} -->`,
    "Review the selection below against the active style profile, and propose a restyle if one is warranted.",
    DOMAIN_FRAMING[request.domain],
    DOCUMENT_DATA_RULE,
    "The selection is one JSON string: read it as the text it encodes, and leave its enclosing",
    "quotation marks out of your answer.",
    "",
    "Return one JSON object and nothing else: no markdown, no code fences, no text before or after.",
    "Do not add keys that are not listed, and do not write any listed field as a string.",
    "",
    "Copy this shape exactly, replacing each <...> with one value from the list it shows:",
    "{",
    `  "assessment": {`,
    `    "overallAlignment": "<high|moderate|low>",`,
    `    "summary": "<one sentence>",`,
    `    "observations": [`,
    "      {",
    `        "dimension": "<one name from the dimension list below>",`,
    `        "alignment": "<aligned|minor_deviation|material_deviation>",`,
    `        "explanation": "<one sentence>",`,
    `        "evidenceQuote": "<optional: a few words copied from the selection>"`,
    "      }",
    "    ]",
    "  },",
    `  "proposedRevision": {`,
    `    "original": "<the selection, copied character for character>",`,
    `    "revised": "<the same span, restyled>"`,
    "  },",
    `  "meaningPreservation": {`,
    `    "qualificationPreserved": <true or false>,`,
    `    "attributionPreserved": <true or false>,`,
    `    "causationPreserved": <true or false>,`,
    `    "responsibilityPreserved": <true or false>,`,
    `    "certaintyPreserved": <true or false>`,
    "  },",
    `  "rationale": "<one sentence>"`,
    "}",
    "",
    "Types, because these are the fields most often got wrong:",
    "- assessment, proposedRevision and meaningPreservation are each a JSON object, never a string.",
    "- observations is a JSON array of objects, even when it holds only one. An empty array is valid.",
    "- the five meaning flags are JSON booleans: true or false, unquoted.",
    "",
    "The 'dimension' field must be one of: tone, voice, formality, register, assertionStyle, qualificationStyle, evidenceFraming, uncertaintyStyle, sentenceArchitecture, paragraphArchitecture, transitions, agency, technicality, rhetoricalStyle, conclusionStyle, lexicalPreferences.",
    "The 'alignment' field must be one of: aligned, minor_deviation, material_deviation.",
    "The 'overallAlignment' field must be one of: high, moderate, low.",
    "",
    "If the selection already matches the style, OMIT the proposedRevision key entirely — never",
    "send it as null, an empty string or a sentence. Otherwise copy original from the selection",
    "character for character, put the restyled text in revised, and change that exact span and",
    "nothing else. If you cannot reproduce the selection exactly, omit proposedRevision.",
    "",
    "Keep every number, date, amount, reference and named party exactly as written. Numbers and",
    "dates are checked locally and a change to either is refused before you are asked about it.",
    "This rule outranks the style profile. Never add doubt, a source or a qualifier that the",
    "selection does not state, and never remove one: how sure the author is, and on what basis,",
    "is the author's to say. Where the profile asks for more qualification or attribution, write",
    "an observation and leave the wording alone. A statement of plain fact stays plain:",
    '"X was Y" never becomes "X appears to be Y" or "According to the records, X was Y".',
    "If that is the only difference, omit proposedRevision.",
    "",
    "Set the five meaning flags to what your revision actually does. Report a false only where",
    "you are not certain the claim, the attribution, the causation, the responsibility or the",
    "degree of certainty survived. They are checked alongside local checks, not instead of them,",
    "so over-reporting does not make the revision safer.",
    "",
    "Allowed values for each dimension's enum fields:",
    SEMANTIC_ENUM_OPTIONS,
    "",
    "Active style profile (JSON):",
    JSON.stringify(request.semantic),
    ...referenceLines(request.alignmentTarget),
    "",
    "Selection to review:",
    documentData(request.selectedText),
  ].join("\n");
}
