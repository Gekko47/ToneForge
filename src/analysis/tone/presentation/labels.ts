/**
 * Plain-English names shown to the reader (R §5.6). Primary text never shows a
 * dimension ID, a field name or a registry subcategory as written.
 */
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ObservedValue } from "../contracts/observedFields";

export const DIMENSION_NAMES: Readonly<Record<ToneDimensionId, string>> = {
  T1: "Overall tone",
  T2: "Voice (who is speaking)",
  T3: "Formality",
  T4: "Audience level",
  T5: "How firmly things are stated",
  T6: "Qualifications and caveats",
  T7: "Evidence and sources",
  T8: "Uncertainty and confidence",
  T9: "Who is responsible",
  T10: "Technical depth",
  T11: "Sentence style",
  T12: "Paragraph flow",
  T13: "Linking between ideas",
  T14: "Approach to the argument",
  T15: "Word choice",
  T16: "Conclusions and recommendations",
};

const names = (source: string): Readonly<Record<string, string>> =>
  Object.fromEntries(source.split("|").map((pair) => pair.split("=") as [string, string]));

export const SUBCATEGORY_NAMES: Readonly<Record<string, string>> = names(
  [
    "neutral/objective=Neutral and factual|analytical=Analytical|assertive=Forceful",
    "cautious/reserved=Cautious|persuasive/advocacy=Persuading the reader|advisory/recommendatory=Giving advice",
    "conversational/informal=Conversational|critical/evaluative=Critical|empathetic/supportive=Supportive",
    "first singular=Writing as I|first plural=Writing as we|impersonal/institutional=Impersonal voice",
    "third-person author reference=Author named in the third person|agent-suppressed passive=Passive with no actor",
    "direct reader address=Speaking to the reader|collective voice=Visible author|attribution to external source=Crediting others",
    "contractions=Contractions|colloquial vocabulary=Everyday wording|idioms=Idioms",
    "discourse-marker openings=Chatty openings|direct address=Direct address|slang/casual intensifiers=Casual emphasis",
    "formal legal/technical constructions=Formal wording|ornate language=Elaborate wording",
    "specialist=Written for specialists|professional generalist=Written for professionals|legal/formal=Legal wording",
    "executive=Written for decision makers|public=Written for any reader|instructional=Instructions",
    "academic=Academic wording|internal organisational=Internal wording",
    "definitive=Stated as certain|strong-qualified=Firm with limits|balanced=Balanced statements",
    "tentative inference=Tentative view|possibility/hypothesis=Depends on conditions",
    "inability to conclude=No firm view|recommendation/normative=Recommendation wording",
    "assumptions beside opinions=Assumptions next to opinions|limitations=Stated limits|conditionals=Conditions",
    "scope restrictions=Limits of scope|reliance on supplied information=Reliance on information supplied",
    "caveats=Caveats|fact/inference/opinion distinction=Fact kept apart from opinion",
    "qualification placement=Where caveats sit|summary-vs-detail consistency=Summary against detail",
    "direct observation=Seen first hand|documentary=Documents|party/witness account=Accounts from others",
    "expert interpretation=Expert reading|inference=Inference|assumption=Assumption|external authority=Outside authority",
    "disputed/unverified=Disputed material|absence of evidence=Missing evidence",
    "explicit uncertainty=Stated uncertainty|probability=Likelihood wording|confidence language=Stated confidence",
    "ranges/estimates=Ranges and estimates|known unknowns=Known gaps|data limitations=Gaps in the data",
    "alternative explanations=Other explanations|unresolved disputes=Open disputes|precision of confidence=Care over certainty",
    "named vs unnamed actor=Naming who acted|active vs passive=Active or passive|explicit vs ambiguous responsibility=Clear responsibility",
    "organisational vs individual=Organisation or person|attribution of decisions/omissions=Who decided or failed to",
    "action vs outcome=Action or result|causation vs sequence=Cause or order of events",
    "specialist density=Specialist terms|unexplained terms=Unexplained terms|defined-term use=Defined terms",
    "acronyms in prose=Abbreviations|plain-language explanation=Plain explanations|precision vs accessibility=Precision against ease",
    "shifts in assumed expertise=Change in assumed knowledge|length distribution=Sentence length|simple vs complex=Sentence complexity",
    "clause density=Clauses per sentence|parentheticals=Asides in brackets|front-loaded vs delayed proposition=Where the point comes",
    "fragments=Fragments|variety=Sentence variety|repeated templates=Repeated patterns|nested clauses=Clauses inside clauses",
    "topic sentence=Opening sentence|evidence-first=Order of evidence|explanation-first=Explanation first",
    "conclusion-first=Conclusion first|one vs multi-point=Points per paragraph|length/density=Paragraph length",
    "signposting=Signposting|evidence→analysis→conclusion transitions=Moving from evidence to conclusion",
    "additive=Adding points|contrastive=Contrasts|causal=Causes|inferential=Drawing conclusions|concessive=Concessions",
    "sequencing=Order of steps|summary=Summing up|section-purpose signposting=Signposting purpose",
    "abrupt vs bridged topic changes=Topic changes|explanatory=Explaining|evaluative=Judging|comparative=Comparing",
    "argumentative=Arguing a case|evidential=Built on evidence|narrative/chronological=Telling events in order",
    "problem-solution=Problem and answer|recommendation-led=Led by recommendations",
    "preferred neutral terms=Words you avoid|evaluative adjectives/adverbs=Judging words|emotive language=Emotional wording",
    "intensifiers=Emphasis words|hedges=Softening words|stock phrases=Stock phrases",
    "first-person stance markers=Personal views|loaded/conclusory language=Loaded wording",
    "consistent terms for comparable parties/events=Consistent naming",
    "direct vs qualified=Direct or qualified ending|reasoning summary before conclusion=Reasons before the conclusion",
    "link to evidence=Link to evidence|limitations stated=Limits stated|recommendation strength=Strength of advice",
    "conditional vs unconditional=Conditions on the outcome|finding vs recommendation=Finding or advice",
  ].join("|"),
);

/** An observed value in words. */
export function valueWords(value: ObservedValue["value"]): string {
  if (typeof value === "boolean") return value ? "present" : "not present";
  if (typeof value === "number") return `about ${value} words`;
  return value.replace(/_/g, " ");
}
