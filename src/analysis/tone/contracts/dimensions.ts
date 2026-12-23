/**
 * The closed Tone dimension registry (T1–T16).
 *
 * One frozen source for engines, prompts, comparison and presentation. `surface`
 * is the v2 tier table from §3.5; promotion to `issue` needs calibration
 * evidence. Runtime baseline values are read from `ResolvedPolicy.semantic`,
 * never from a raw profile. Subcategories are stored as a compact |-delimited
 * list so the registry stays data-dense; the exported value is a frozen array.
 */
import { z } from "zod";
import type { SemanticStyleProfile } from "../../../core/domain/SemanticStyleProfile";

export const TONE_DIMENSION_IDS = [
  "T1",
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "T8",
  "T9",
  "T10",
  "T11",
  "T12",
  "T13",
  "T14",
  "T15",
  "T16",
] as const;

export const ToneDimensionIdSchema = z.enum(TONE_DIMENSION_IDS);
export type ToneDimensionId = z.infer<typeof ToneDimensionIdSchema>;

export const TONE_SURFACES = ["issue", "minor", "descriptive"] as const;
export const ToneSurfaceSchema = z.enum(TONE_SURFACES);
export type ToneSurface = z.infer<typeof ToneSurfaceSchema>;

export const TONE_COMPARISON_SCOPE_CLASSES = [
  "stable",
  "like-function",
  "function-dependent",
] as const;
export const ToneComparisonScopeSchema = z.enum(TONE_COMPARISON_SCOPE_CLASSES);
export type ToneComparisonScope = z.infer<typeof ToneComparisonScopeSchema>;

export interface ToneDimensionDefinition {
  readonly id: ToneDimensionId;
  readonly label: string;
  readonly profileKey: keyof SemanticStyleProfile;
  readonly measured: boolean;
  readonly model: boolean;
  readonly scopeClass: ToneComparisonScope;
  readonly surface: ToneSurface;
  readonly subcategories: readonly string[];
}

const list = (source: string): readonly string[] => Object.freeze(source.split("|"));

/**
 * T15's avoid-list is a stable cross-section signal; its evaluative-density
 * subcategory is narrowed to function-dependent by `comparisonPlan` (§5.2).
 */
export const TONE_DIMENSIONS = Object.freeze([
  {
    id: "T1",
    label: "Overall professional tone",
    profileKey: "tone",
    measured: false,
    model: true,
    scopeClass: "like-function",
    surface: "issue",
    subcategories: list(
      "neutral/objective|analytical|assertive|cautious/reserved|persuasive/advocacy|advisory/recommendatory|conversational/informal|critical/evaluative|empathetic/supportive",
    ),
  },
  {
    id: "T2",
    label: "Voice and point of view",
    profileKey: "voice",
    measured: true,
    model: false,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "first singular|first plural|impersonal/institutional|third-person author reference|agent-suppressed passive|direct reader address|collective voice|attribution to external source",
    ),
  },
  {
    id: "T3",
    label: "Formality",
    profileKey: "formality",
    measured: true,
    model: false,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "contractions|colloquial vocabulary|idioms|discourse-marker openings|direct address|slang/casual intensifiers|formal legal/technical constructions|ornate language",
    ),
  },
  {
    id: "T4",
    label: "Register and audience",
    profileKey: "register",
    measured: false,
    model: true,
    scopeClass: "like-function",
    surface: "minor",
    subcategories: list(
      "specialist|professional generalist|legal/formal|executive|public|instructional|academic|internal organisational",
    ),
  },
  {
    id: "T5",
    label: "Assertiveness and commitment",
    profileKey: "assertionStyle",
    measured: true,
    model: true,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "definitive|strong-qualified|balanced|tentative inference|possibility/hypothesis|inability to conclude|recommendation/normative",
    ),
  },
  {
    id: "T6",
    label: "Qualification and reservation",
    profileKey: "qualificationStyle",
    measured: true,
    model: true,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "assumptions beside opinions|limitations|conditionals|scope restrictions|reliance on supplied information|caveats|fact/inference/opinion distinction|qualification placement|summary-vs-detail consistency",
    ),
  },
  {
    id: "T7",
    label: "Evidence framing and attribution",
    profileKey: "evidenceFraming",
    measured: false,
    model: true,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "direct observation|documentary|party/witness account|expert interpretation|inference|assumption|external authority|disputed/unverified|absence of evidence",
    ),
  },
  {
    id: "T8",
    label: "Uncertainty and confidence",
    profileKey: "uncertaintyStyle",
    measured: true,
    model: true,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "explicit uncertainty|probability|confidence language|ranges/estimates|known unknowns|data limitations|alternative explanations|unresolved disputes|precision of confidence",
    ),
  },
  {
    id: "T9",
    label: "Agency and attribution of action",
    profileKey: "agency",
    measured: false,
    model: true,
    scopeClass: "like-function",
    surface: "issue",
    subcategories: list(
      "named vs unnamed actor|active vs passive|explicit vs ambiguous responsibility|organisational vs individual|attribution of decisions/omissions|action vs outcome|causation vs sequence",
    ),
  },
  {
    id: "T10",
    label: "Technicality and density",
    profileKey: "technicality",
    measured: true,
    model: true,
    scopeClass: "function-dependent",
    surface: "minor",
    subcategories: list(
      "specialist density|unexplained terms|defined-term use|acronyms in prose|plain-language explanation|precision vs accessibility|shifts in assumed expertise",
    ),
  },
  {
    id: "T11",
    label: "Sentence architecture and cadence",
    profileKey: "sentenceArchitecture",
    measured: true,
    model: false,
    scopeClass: "function-dependent",
    surface: "descriptive",
    subcategories: list(
      "length distribution|simple vs complex|clause density|parentheticals|front-loaded vs delayed proposition|fragments|variety|repeated templates|nested clauses",
    ),
  },
  {
    id: "T12",
    label: "Paragraph architecture and flow",
    profileKey: "paragraphArchitecture",
    measured: true,
    model: true,
    scopeClass: "like-function",
    surface: "minor",
    subcategories: list(
      "topic sentence|evidence-first|explanation-first|conclusion-first|one vs multi-point|length/density|signposting|evidence→analysis→conclusion transitions",
    ),
  },
  {
    id: "T13",
    label: "Transitions and discourse markers",
    profileKey: "transitions",
    measured: true,
    model: false,
    scopeClass: "function-dependent",
    surface: "descriptive",
    subcategories: list(
      "additive|contrastive|causal|inferential|concessive|sequencing|summary|section-purpose signposting|abrupt vs bridged topic changes",
    ),
  },
  {
    id: "T14",
    label: "Rhetorical approach",
    profileKey: "rhetoricalStyle",
    measured: false,
    model: true,
    scopeClass: "like-function",
    surface: "minor",
    subcategories: list(
      "explanatory|analytical|evaluative|comparative|argumentative|evidential|narrative/chronological|problem-solution|recommendation-led",
    ),
  },
  {
    id: "T15",
    label: "Lexical preferences and evaluative language",
    profileKey: "lexicalPreferences",
    measured: true,
    model: false,
    scopeClass: "stable",
    surface: "issue",
    subcategories: list(
      "preferred neutral terms|evaluative adjectives/adverbs|emotive language|intensifiers|hedges|stock phrases|first-person stance markers|loaded/conclusory language|consistent terms for comparable parties/events",
    ),
  },
  {
    id: "T16",
    label: "Conclusion and recommendation",
    profileKey: "conclusionStyle",
    measured: false,
    model: true,
    scopeClass: "like-function",
    surface: "issue",
    subcategories: list(
      "direct vs qualified|reasoning summary before conclusion|link to evidence|limitations stated|recommendation strength|conditional vs unconditional|finding vs recommendation|summary-vs-detail consistency",
    ),
  },
] as const satisfies readonly ToneDimensionDefinition[]);

export function toneDimensionById(id: ToneDimensionId): ToneDimensionDefinition {
  const dimension = TONE_DIMENSIONS.find((entry) => entry.id === id);
  if (dimension === undefined) throw new Error(`Unknown tone dimension: ${id}`);
  return dimension;
}
