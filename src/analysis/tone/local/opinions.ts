/**
 * Fact, opinion, assumption and instruction (TN-12), and what each section should
 * hold (TN-13).
 *
 * Code can see whether a judgement is introduced as one, and where it sits. It
 * cannot tell whether an unusual sentence is a judgement at all, so what is not
 * recognised is left alone.
 */
import type { SectionFunction } from "../../structure/types";
import type { LocalToneFinding, LocalToneSettings, TonePlace } from "./types";
import { ownText, placeOf, wholePlace, type VoiceSentence } from "./voice";

const OPINION =
  /\b[Ii]n my (?:own |professional |considered )?(?:opinion|view|judge?ment|assessment|estimation)\b|\bI (?:do not |therefore |also |would |have )?(?:believed?|think|thought|concluded?|agree|disagree|accept|suspect|feel)\b(?!\s+(?:the|that the) (?:facts|contents|opinions))|\bI (?:do not |therefore |also |would )?consider\b(?!\s+(?:whether|each|first|next|below|in section|the (?:following|evidence|documents|question)))|\bI (?:have formed|am of|hold|take|reached?) (?:the|an?) (?:opinion|view|conclusion)\b|\b[Mm]y (?:own )?(?:opinion|view|conclusion|assessment) (?:is|remains|on)\b|\b[Ii]t (?:seems|appears) to me\b|\bI (?:am|was) (?:not )?(?:satisfied|persuaded|convinced)\b|\bI (?:find|regard|assess|estimate|value|allow|would expect|prefer)\b/;

const DATE =
  /\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/;

const JUDGED =
  "(?:un)?reasonabl[ey]|(?:in)?adequate(?:ly)?|excessive(?:ly)?|(?:in)?sufficient(?:ly)?|unnecessary|avoidable|unavoidable|foreseeable|(?:in)?appropriate(?:ly)?|substandard|poor(?:ly)?|deficient|unsatisfactory|unacceptable|(?:un)?justified|(?:un)?realistic|incompetent(?:ly)?|careless(?:ly)?|badly|ample|unsuitable|unsuited|unfit|premature|ill-conceived|undersized|oversized|cursory|superficial|flawed|defective|faulty|inflated|overstated|understated|exaggerated|unsupported|wrong(?:ly)?|incorrect(?:ly)?|mistaken|unsafe|dangerous|unworkable|unsound|ineffective|inefficient(?:ly)?|disorganised|chaotic|lacking|(?:far |much )?too \\w+|(?:well |far )?(?:above|below|short of) (?:the |a |any )?(?:\\w+ )?(?:market|standard|norm|average|good practice|requirement)|not (?:good|fit|suitable|necessary|reasonable|adequate)|below the standard|at fault|to blame";
const JUDGEMENTS: readonly RegExp[] = [
  new RegExp(`\\b(?:is|was|were|are|be|been|being)\\s+(?:\\w+\\s+){0,2}?(?:${JUDGED})\\b`, "i"),
  new RegExp(
    `\\b(?:managed|planned|designed|supervised|performed|executed|carried out|resourced|handled)\\s+(?:\\w+\\s+)?(?:${JUDGED})\\b`,
    "i",
  ),
  /\b(?:unreasonable|inadequate|excessive|unjustified|unrealistic|poor|substandard|careless)\s+(?:design|workmanship|planning|supervision|management|detailing|allowance|rates?|programme|quality|coordination|resourcing)\b/i,
  /(?<!\bnot (?:yet )?)\bcaused\b(?! (?:by|to) \w+ing\b)(?!\s+by\s+(?:a |an |the )?(?:heavy |high |severe )?(?:weather|storm|rain|flood|fire|wind|lightning))/i,
  /\b(?:main|principal|primary|real|effective|sole|root|dominant|true|likely|probable|only) (?:cause|reason)\b|\b(?:is|was|are|were) the (?:cause|result|consequence) of\b/i,
  /\b(?:attributable|down) to\b|\b(?:is|was|were|are) (?:largely |mainly |entirely |solely |partly )?due to (?:the|an?|its|their|his|her|poor|late|lack|insufficient|inadequate)\b|\bresulted from\b|\bbrought about by\b|\b(?:stems?|stemmed|arose|arises?) from\b|\bthe (?:\w+ )?reason (?:that|why|for)\b/i,
  /\bresponsible for (?:the |this |that |these |all )?(?:\w+ )?(?:delay|delays|defects?|damage|failure|loss|overrun|cracks?|cracking|leak|errors?)\b/i,
  /\b(?:should|ought to|need not|could easily|could and should|could not|could(?= have been (?:\w+ly )?(?:avoided|prevented|reduced|mitigated|finished|completed|saved|foreseen))) (?:not |never )?have\b(?!\s+(?:started|finished|been (?:issued|completed|received|delivered)) (?:on|by)\b)/i,
  /\b(?:failed|broke|leaked|cracked|collapsed|stopped|overran|happened|occurred|came about|was late|were late)\b[^.;]{0,30}\bbecause\b/i,
  /\b(?:fell|falls|fall) short of\b|\b(?:no|without) (?:proper |good )?(?:basis|justification|excuse)\b/i,
  /\bfailed to (?:take|provide|plan|manage|check|warn|notify|coordinate|supervise|act|allow|consider|mitigate|give|make|issue|follow)\b/i,
  /\b(?:but for|otherwise|without|had|better|competent|proper|earlier)\b[^.;]{0,80}\bwould (?:not |never |still |otherwise )?have\b(?! been (?:about |around |some )?[£$€]?\d)|\bwould otherwise have\b/i,
  /\b(?:late|delay|slow|short|shortage|lack|failure|absence|change|poor|early)\w*\b[^.;]{0,50}\b(?:delayed|pushed|forced|led to|prevented|prolonged|held up|contributed to|drove|meant that)\b/i,
  /\b(?:better|proper|competent) (?:planning|management|supervision|workmanship|contractor|design)\b/i,
];

/** The sentence says where the point comes from, so it is not bare. */
const SOURCED =
  /\b(?:exhibit|figure|table|appendix|photograph|see|shows?|showed|shown|records?|recorded|minutes|diary|letter|measured|calculat\w+|results?|tests?|survey|instructed|told|informed|assum\w+|understand)\b|\(\s*[A-Z]{1,5}[- /]?\d/i;

/** What follows a cited table or record is read from it. */
const CITED =
  /\b(?:exhibit|figure|table|photograph|appendix)\s+[A-Z\d]|\b(?:records?|logs?|results?) shows?\b/i;

/** A rule, a condition or what happens in general is not a verdict on these events. */
const GENERAL =
  /\b(?:if|unless|whether|where|whenever|might|must|shall|can|will|would (?:not )?be|typically|generally|usually|normally|often|in general|in such cases|requir(?:es|ed|ing|ements?)|depends?|intended to|designed to)\b/i;
const MAY = /\bmay\b/;
/** Joint authors, and a line of a reading list. */
const OURS_OR_CITED =
  /\b[Ww]e (?:find|consider|conclude|believe|think|agree|disagree|understand|estimate)\b|\b[Ii]n our (?:view|opinion)\b|\b(?:[Cc]ourt|[Tt]ribunal|[Jj]udge|[Aa]rbitrator|[Aa]djudicator|Board) (?:\w+ )?(?:held|found|ruled|decided|concluded|determined)\b|\bstatutes?\b|\bJustice \p{Lu}|\.{5}|\bJournal\b|https?:|\bet al\b/u;
/** What was, or should have been: a verdict looks back. */
const LOOKS_BACK =
  /\b(?:was|were|did|had|caused|failed|fell|resulted|stemmed|arose|delayed|prevented|forced|led|contributed|pushed|prolonged|overran|broke|leaked|cracked|collapsed|managed|planned|supervised|performed|executed|resourced|handled)\b|\b(?:should|ought to|could|need|would) (?:not |never )?have\b/i;
const FAULT =
  /\b(?:is|are) (?:\w+ly )?(?:to blame|at fault|responsible for|defective|inadequate|excessive|unreasonable|unrealistic|unsafe|substandard|wrong|incorrect|overstated|understated|inflated|exaggerated|the (?:cause|result|consequence) of|due to)\b|\b(?:main|principal|primary|real|root|dominant|true|likely|probable) cause\b|\b(?:far|much) too\b|\bstems? from\b/i;

const judgementIn = (text: string): RegExpExecArray | null => {
  if ([GENERAL, MAY, OURS_OR_CITED].some((pattern) => pattern.test(text))) return null;
  if (!(LOOKS_BACK.test(text) || FAULT.test(text))) return null;
  for (const pattern of JUDGEMENTS) {
    const found = pattern.exec(text);
    if (found !== null) return found;
  }
  return null;
};

/** Where opinion is the point of the section, it needs no introduction. */
const OPINION_SECTIONS: ReadonlySet<SectionFunction> = new Set([
  "opinion",
  "conclusions",
  "recommendations",
  "executive_summary",
  "responses_to_questions",
  "appendices",
  "references",
  "title_cover",
  "tables_data",
]);

const SECTION_NAMES: Readonly<Partial<Record<SectionFunction, string>>> = {
  chronology: "a chronology",
  background: "a background section",
  instructions: "an instructions section",
  evidence_considered: "a section on the evidence",
  introduction: "an introduction",
  methodology: "a section on method",
};

function bySection(
  sentences: readonly VoiceSentence[],
  place: (sentence: VoiceSentence) => TonePlace | null,
): { section: VoiceSentence; places: TonePlace[] }[] {
  const sections = new Map<string, { section: VoiceSentence; places: TonePlace[] }>();
  sentences.forEach((sentence) => {
    const found = place(sentence);
    if (found === null) return;
    const entry = sections.get(sentence.sectionId) ?? { section: sentence, places: [] };
    entry.places.push(found);
    sections.set(sentence.sectionId, entry);
  });
  return [...sections.values()];
}

const named = (heading: string): string => (heading.trim() === "" ? "the opening" : heading.trim());

/** Opinion where the reader expects only what happened (TN-13). */
export function findMisplacedOpinion(
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): LocalToneFinding[] {
  const factual = new Set(settings.factualSections);
  return bySection(sentences, (sentence) => {
    if (!factual.has(sentence.purpose)) return null;
    const own = ownText(sentence);
    const found = OPINION.exec(own) ?? (SOURCED.test(own) ? null : judgementIn(own));
    return found === null ? null : wholePlace(sentence);
  }).map(({ section, places }) => ({
    key: `tone-local-section-${section.sectionId}`,
    check: "sectionPurpose",
    priority: "medium",
    confidence: "moderate",
    headline:
      places.length === 1
        ? `An opinion in ${SECTION_NAMES[section.purpose] ?? "a factual section"}`
        : `${places.length} opinions in ${SECTION_NAMES[section.purpose] ?? "a factual section"}`,
    summary: `Readers expect “${named(section.heading)}” to say only what happened. Your opinion belongs in your analysis.`,
    whyItMatters: "Fact and opinion should be easy to tell apart.",
    places,
  }));
}

/** How many sentences say that they are the author's opinion. */
export const opinionsIntroduced = (sentences: readonly VoiceSentence[]): number =>
  sentences.filter((sentence) => OPINION.test(sentence.text)).length;

/** Sentences with no source and no words to say that they are an opinion. */
function withNoIntroduction(
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): VoiceSentence[] {
  const factual = new Set(settings.factualSections);
  // In a report that never introduces an opinion, there is no pattern to depart from.
  if (opinionsIntroduced(sentences) < 2) return [];
  let introduced = -1;
  let cited = -1;
  return sentences.filter((sentence) => {
    if (OPINION.test(sentence.text)) introduced = sentence.paragraph;
    if (introduced === sentence.paragraph) return false;
    if (CITED.test(sentence.text)) cited = sentence.paragraph;
    if (cited === sentence.paragraph) return false;
    if (factual.has(sentence.purpose) || OPINION_SECTIONS.has(sentence.purpose)) return false;
    return !SOURCED.test(ownText(sentence));
  });
}

/** Of those, the ones whose words do not show here whether they are a judgement (TN-12). */
export const possibleOpinions = (
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): VoiceSentence[] =>
  withNoIntroduction(sentences, settings).filter(
    (sentence) =>
      sentence.reported.length === 0 &&
      !sentence.text.includes("\u00a4") &&
      !OURS_OR_CITED.test(sentence.text) &&
      judgementIn(sentence.text) === null,
  );

/** A judgement given with nothing to say that it is one (TN-12). */
export function findOpinionAsFact(
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): LocalToneFinding[] {
  return bySection(withNoIntroduction(sentences, settings), (sentence) =>
    judgementIn(ownText(sentence)) === null ? null : wholePlace(sentence),
  ).map(({ section, places }) => ({
    key: `tone-local-opinion-${section.sectionId}`,
    check: "opinionAsFact",
    priority: "medium",
    confidence: "moderate",
    headline:
      places.length === 1
        ? "Is this a fact or your opinion?"
        : `Are these ${places.length} statements facts or your opinion?`,
    summary:
      "Elsewhere you introduce your opinions. Here a judgement is given with no such words and no source.",
    whyItMatters: "Fact and opinion should be easy to tell apart.",
    places,
  }));
}

const UNDERSTAND = /\bI (?:understand|am (?:told|informed))\b/;
const EVENT =
  /\b(?:started|began|finished|(?:was|were) (?:issued|completed|signed|delivered|sent|received|held|installed|approved|instructed)|took place|arrived|met)\b[^.]{0,30}\b(?:on|in)\b/i;
const INTRODUCED = /\b(?:in my (?:opinion|view)|I (?:believe|think|consider|feel))\b/i;

/** Words of one kind used to introduce another (TN-12). */
export function findMixedIntroductions(sentences: readonly VoiceSentence[]): LocalToneFinding[] {
  const findings: LocalToneFinding[] = [];
  const events = sentences.flatMap((sentence) => {
    const own = ownText(sentence);
    const intro = INTRODUCED.exec(own);
    if (intro === null || !EVENT.test(own) || !DATE.test(own) || judgementIn(own) !== null)
      return [];
    return [placeOf(sentence, intro.index, intro.index + intro[0].length)];
  });
  if (events.length > 0) {
    findings.push({
      key: "tone-local-fact-as-opinion",
      check: "factAsOpinion",
      priority: "medium",
      confidence: "moderate",
      headline: "A dated event is given as your opinion",
      summary:
        "If a record shows it, say so. If you were told it, or have assumed it, say that instead.",
      whyItMatters: "Fact and opinion should be easy to tell apart.",
      places: events,
    });
  }
  const hearsay = sentences.flatMap((sentence) => {
    const intro = UNDERSTAND.exec(sentence.text);
    if (intro === null || judgementIn(sentence.text.slice(intro.index)) === null) return [];
    return [placeOf(sentence, intro.index, intro.index + intro[0].length)];
  });
  if (hearsay.length > 0) {
    findings.push({
      key: "tone-local-understand",
      check: "opinionWords",
      priority: "low",
      confidence: "low",
      headline: "Whose judgement is this?",
      summary: "These words introduce what you were told, but what follows is a judgement.",
      whyItMatters: "The reader must know whether you hold the opinion or are passing it on.",
      places: hearsay,
    });
  }
  const formal = sentences.filter(({ text }) =>
    /\bin my (?:opinion|view)\b|\bI consider that\b/i.test(text),
  );
  const loose = sentences.flatMap((sentence) => {
    const found = /\bI (?:just |rather )?(?:think|feel|guess|suspect|reckon)\b/.exec(sentence.text);
    return found === null ? [] : [placeOf(sentence, found.index, found.index + found[0].length)];
  });
  const [example] = formal;
  if (loose.length > 0 && formal.length > loose.length && example !== undefined) {
    findings.push({
      key: "tone-local-opinion-words",
      check: "opinionWords",
      priority: "low",
      confidence: "high",
      headline: `“${loose[0]?.text ?? "I think"}” is weaker than your other opinions`,
      summary: "Most of your opinions are introduced more firmly. One form keeps them equal.",
      whyItMatters: "A reader may take the different words to mean that you are less sure.",
      places: [...loose, wholePlace(example, true)],
    });
  }
  return findings;
}

const HEDGE =
  /\b(?:may|might|could|possibly|perhaps|somewhat|some|certain|to some extent|in some respects|generally|largely|not entirely|arguably|potentially)\b/gi;

/** A limit so qualified that nobody could say what it is (TN-13). */
export function findVagueLimits(sentences: readonly VoiceSentence[]): LocalToneFinding[] {
  const places = sentences.flatMap((sentence) => {
    if (sentence.purpose !== "limitations_assumptions") return [];
    const hedges = ownText(sentence).match(HEDGE) ?? [];
    return hedges.length >= 3 ? [wholePlace(sentence)] : [];
  });
  if (places.length === 0) return [];
  return [
    {
      key: "tone-local-limits",
      check: "vagueLimit",
      priority: "medium",
      confidence: "moderate",
      headline: "This limit is hard to pin down",
      summary: "Say what you did not see or do, and what it could change.",
      whyItMatters: "A limit on an opinion has to be stated, not hinted at.",
      places,
    },
  ];
}

const COMMON = new Set(
  "about above after again against also although among another because been before being below between both could does done down during each either even every from further have having here however into itself just less made make more most much must need only other over report same section should since some such than that their them then there therefore these they this those through under until upon very were what when where whether which while will with within without would your opinion view consider conclude summary".split(
    " ",
  ),
);
export const stems = (text: string): Set<string> =>
  new Set(
    (text.toLowerCase().match(/[a-z]{4,}/g) ?? [])
      .filter((word) => !COMMON.has(word))
      .map((word) => word.replace(/(?:ings?|ed|es|s|ly|ment|ion|ions)$/, "").slice(0, 7)),
  );

/** A judgement in the summary about things the body never mentions (TN-13). */
export function findNewSummaryPoints(sentences: readonly VoiceSentence[]): LocalToneFinding[] {
  const inSummary = (sentence: VoiceSentence): boolean => sentence.purpose === "executive_summary";
  const body = sentences.filter((sentence) => !inSummary(sentence));
  if (body.length < 10) return [];
  const known = stems(body.map(({ text }) => text).join(" "));
  const places = sentences.filter(inSummary).flatMap((sentence) => {
    const own = ownText(sentence);
    if (judgementIn(own) === null && !OPINION.test(own)) return [];
    const words = [...stems(own)];
    const missing = words.filter((word) => !known.has(word));
    return words.length >= 4 && missing.length * 2 >= words.length ? [wholePlace(sentence)] : [];
  });
  if (places.length === 0) return [];
  return [
    {
      key: "tone-local-summary",
      check: "summaryPoint",
      priority: "medium",
      confidence: "moderate",
      headline: "The summary makes a point the report does not",
      summary:
        "Most of these words appear nowhere else. Add the reasoning, or leave the point out.",
      whyItMatters: "A summary should hold only what the report explains.",
      places,
    },
  ];
}
