/** Each sentence of the report, what the model said it is, and what its own words show. */
import { subjectWords } from "../checks/primitives";
import type { ExpertReportClaim } from "../contracts/claim";
import type { ArgumentPlace } from "../contracts/argument";
import type { ExtractionBatch } from "../extraction/batch";

export interface ReportSentence {
  readonly id: string;
  readonly text: string;
  /** With the sentence before it, when its own words do not say what they are about. */
  readonly inContext: string;
  readonly start: number;
  readonly end: number;
  readonly section: string;
  readonly sectionId: string;
  readonly paragraphId: string;
  /** Position in the report. */
  readonly order: number;
  readonly claims: readonly ExpertReportClaim[];
  /** Shortened words, so "caused" and "cause" meet. For finding likely pairs only. */
  readonly roots: ReadonlySet<string>;
  /** The report has these exact words three or more times. */
  readonly repeated?: boolean;
  /** An item in a list that the report introduces as its assumptions. */
  readonly listedAssumption?: boolean;
}

/** Word gives a footnote mark as a control character. */
const ENDS = /[.!?]["”’)\]\p{Cc}]*\s+(?=["“‘([]?[A-Z0-9])/gu;
const NOT_AN_END =
  /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Nos?|[Cc]ls?|[Pp]aras?|Figs?|[Aa]pp|[Aa]pprox|e\.g|i\.e|Ltd|vs?|[A-Z])|^\s*\(?[\da-z]{1,3}\)?)\.$/;
/** "In Appendix C." ends a sentence, though a capital and a stop usually do not. */
const NAMED_PART =
  /\b(?:Appendix|Annex|Schedule|Panel|Block|Zone|Unit|Phase|Part|Option|Scenario|Case) [A-Z]\.$/;

function sentenceSpans(text: string): [number, number][] {
  const spans: [number, number][] = [];
  let from = 0;
  [...text.matchAll(ENDS)].forEach((match) => {
    const stop = match.index + match[0].trimEnd().length;
    const head = text.slice(from, match.index + 1);
    if (NOT_AN_END.test(head) && !NAMED_PART.test(head)) return;
    spans.push([from, stop]);
    from = match.index + match[0].length;
  });
  if (text.slice(from).trim() !== "") spans.push([from, text.trimEnd().length]);
  return spans;
}

/** Words that say how an opinion is held, not what it is about. */
const ABOUT_THE_OPINION = new Set(
  "opinion view consider conclude conclusion believe think report section paragraph above below may might could likely probably possibly possible would not never therefore also however expert none neither nor without did does any had".split(
    " ",
  ),
);

/** "Heated" and "heating", "inspect" and "inspection", "treated" and "untreated". */
function rootOf(word: string): string {
  const cut = word
    .replace(/^un(?!der|it|til|ion|iv|less)(?=\w{4})/, "")
    .replace(/(?:ments?|ings?|ions?|ures?|ed|es|ly|e|s)$/, "");
  return (cut.length >= 3 ? cut : word).slice(0, 6);
}

export function rootsOf(text: string): Set<string> {
  return new Set(
    subjectWords(text)
      .filter((word) => !ABOUT_THE_OPINION.has(word))
      .map(rootOf),
  );
}

const REPEATED = 3;

/** "Its delay was 7 days", "The report adopts neither value": about what, only the last sentence says. */
const LEANS =
  /^(?:\[[^\]]{1,12}\]\s*)?(?:(?:However|But|And|So|Also|Therefore|Accordingly|Instead),? )?(?:its?|this|these|they|their|those|such|he|she|his|her|both|neither|the (?:former|latter|same))\b|\b(?:neither|either|both|that|those|these|this) (?:values?|figures?|amounts?|dates?|totals?|notices?|instructions?|events?|activity|activities|items?|works?|periods?|documents?|statements?|allegations?|scenarios?)\b|\b(?:gives?|gave|shows?|showed|records?|recorded|states?|stated|puts?|quotes?|quoted) the (?:date|figure|value|sum|status)\b(?! (?:of|for)\b)|\bthe same (?!as\b|time\b|way\b)[a-z]+/i;

/** "I have made the following assumptions." with the list to come, and nothing after it. */
const LIST_LEAD =
  /\b(?:(?:I|we)\b[^.:;]{0,40}?\bfollowing assumptions?|following assumptions? (?:have been|are|were) (?:made|adopted))\s*[.:]$/i;
/** The first paragraph in the author's own voice ends the list. */
const AFTER_THE_LIST = /^\s*(?:(?:\(?(?:\d{1,3}|[a-z]|[ivx]+)[.)]|[-•–])\s*)?(?:I|If|My|These)\b/;

function markListed(sentences: readonly ReportSentence[]): ReportSentence[] {
  let lead: ReportSentence | undefined;
  let paragraph = "";
  return sentences.map((sentence) => {
    const first = sentence.paragraphId !== paragraph;
    paragraph = sentence.paragraphId;
    if (LIST_LEAD.test(sentence.text)) {
      lead = sentence;
      return sentence;
    }
    if (lead === undefined || sentence.paragraphId === lead.paragraphId) return sentence;
    if (sentence.sectionId !== lead.sectionId || (first && AFTER_THE_LIST.test(sentence.text))) {
      lead = undefined;
      return sentence;
    }
    return { ...sentence, listedAssumption: true };
  });
}

export function reportSentences(
  batches: readonly ExtractionBatch[],
  claims: readonly ExpertReportClaim[],
): ReportSentence[] {
  const byParagraph = new Map<string, ExpertReportClaim[]>();
  claims.forEach((claim) => {
    const own = byParagraph.get(claim.evidence.paragraphId) ?? [];
    own.push(claim);
    byParagraph.set(claim.evidence.paragraphId, own);
  });
  let order = 0;
  const sentences = batches.flatMap((batch) =>
    batch.paragraphs.flatMap((paragraph) =>
      sentenceSpans(paragraph.text).map(([from, to], index, spans): ReportSentence => {
        const text = paragraph.text.slice(from, to);
        const before = LEANS.test(text) ? spans[index - 1]?.[0] : undefined;
        const start = paragraph.startOffset + from;
        const end = paragraph.startOffset + to;
        order += 1;
        return {
          id: `n${order}`,
          text,
          inContext: paragraph.text.slice(before ?? from, to),
          start,
          end,
          section: batch.sectionTitle,
          sectionId: batch.sectionId,
          paragraphId: paragraph.paragraphId,
          order,
          claims: (byParagraph.get(paragraph.paragraphId) ?? []).filter(
            ({ evidence }) => evidence.startOffset < end && evidence.endOffset > start,
          ),
          roots: rootsOf(text),
        };
      }),
    ),
  );
  const times = new Map<string, number>();
  sentences.forEach(({ text }) => times.set(text, (times.get(text) ?? 0) + 1));
  return markListed(sentences).map((sentence) =>
    (times.get(sentence.text) ?? 0) >= REPEATED ? { ...sentence, repeated: true } : sentence,
  );
}

export const placeOf = (sentence: ReportSentence, compared = false): ArgumentPlace => ({
  text: sentence.text,
  section: sentence.section,
  start: sentence.start,
  end: sentence.end,
  ...(sentence.inContext === sentence.text ? {} : { inContext: sentence.inContext }),
  ...(compared ? { compared: true } : {}),
});

const CLOSING = /\b(?:summary|conclusions?)\b/i;
export const isClosing = ({ section }: ReportSentence): boolean => CLOSING.test(section);

const HELD = "opinion|view|judge?ment|conclusion|estimation|assessment|belief";
const OWN_WORDS = new RegExp(
  String.raw`\b(?:(?:in|is) my (?:\w+ )?(?:${HELD})|my (?:\w+ )?(?:${HELD}) (?:is|was|remains)|I (?:have )?(?:formed|reached|hold|take) the (?:\w+ )?(?:${HELD})|I (?:would|should) (?:\w+ )?(?:expect|say|put|place|have)|I (?:do not |cannot |firmly |also |therefore )?(?:consider|conclude|believe|think|find|found|regard|accept|value|estimate|attribute|doubt)|I am (?:\w+ )?(?:of the (?:opinion|view)|satisfied|sure|certain|confident|persuaded)|I have (?:no|little) doubt)\b`,
  "i",
);
/** Blame and duty are opinions, whoever is speaking and however plainly. */
const JUDGES = /\b(?:ought (?:not )?to|should (?:not |never )?have)\b/i;
const ASSUMED =
  /\b(?:(?:I|we|report|calculations?|analysis|figures?|valuation|opinion) (?:have |has )?(?:assum|presum)(?:es?|ed)|(?:it is|it has been|instructed to|asked to|told to) (?:assumed?|presumed?|take)|on the assumption|my assumption|assumption is|on the footing that|I (?:have )?(?:proceed|proceeded|worked) on the (?:basis|footing)|(?:have|has) been taken (?:as|to be)|I have taken (?:it|the|that|as)|for (?:the purposes? of this report|present purposes),? I (?:have )?(?:take|treat|assume)\w*)\b/i;
/** Papers say things too, and are not a party. */
const NOT_A_PARTY =
  "report|contract|agreement|letter|email|drawings?|table|figure|appendix|programme|analysis|survey|records?|minutes|specification|log|evidence|documents?|manual|clause|standard|guidance|photographs?|instructions?|questions?|court";
const PARTY = String.raw`(?:[Tt]he|[Aa]) (?!(?:${NOT_A_PARTY})\b)(?:[\w-]+ )?(?!(?:has|have|also|still|now|then)\b)[\w-]+|(?:Mr|Mrs|Ms|Miss|Dr|Professor) [A-Z][\w-]+|[A-Z][a-z]+ (?:Ltd|Limited|plc)`;
const SAYS =
  "(?:says?|said|told (?:me|us)|contends?|contended|alleges?|alleged|claims?(?! for)|claimed|asserts?|asserted|maintains?|maintained|argues?|argued|submits?|states?|stated|denies|denied|disputes?|disputed|suggests?|suggested|recalls?|recalled|remembers?|remembered|insists?|insisted|(?:case|evidence|account|version|position|recollection) (?:is|was) that)";
/** "Heard" from the report itself: its own summary or table is not a party. */
const OWN_PARTS =
  "summary|conclusion|narrative|paragraph|section|passage|chapter|schedule|chronology|annex|appendix|table|figure|analysis|list|amount|sum|total|value|calculation";
const PAPER = new RegExp(`^(?:${NOT_A_PARTY}|(?:${OWN_PARTS})s?)$`, "i");
/** "The closing summary …", "Section 4 …": one of the report's parts is what speaks. */
const PART_AS_SUBJECT = new RegExp(
  String.raw`^(?:\[[^\]]{1,12}\]\s*)?(?:(?:However|But|And|So|Also|Therefore|Accordingly),? )?(?:(?:(?:According to )?(?:[Tt]he)|[Tt]his|[Mm]y) (?:(?!(?:claimant|defendant|respondent)\b)[\w-]+ ){0,2}?(?:${OWN_PARTS})s?\b|(?:Section|Paragraph|Table|Figure|Appendix|Annex|Schedule|Chapter) [A-Z\d][\w.]*)`,
);
/** A claim said to be somebody's, though the sum or table is what the sentence is about. */
const PUT_FORWARD = /\b(?:claimed|alleged|contended|sought|advanced|put forward) by\b/i;

/** "The tenant says …", "Mr Hale's evidence is that …", "According to the owner …". */
const REPORTED = new RegExp(
  `\\b(${PARTY})(?:['’]s?)?(?: (?:has|have|also|still|now|then))* ${SAYS}\\b|\\b[Aa]ccording to (${PARTY})\\b`,
  "g",
);

/** "The date stated in the deed": a thing that is stated, and nobody who states it. */
const STATED_THING = /^(?:date|period|duration|number|rate|price|quantity|time|term|condition)s?$/i;
/** "… records the company's position in these words:" introduces that party's account. */
const POSITION =
  /\b(?!(?:report|document|survey)\b)[\w-]+(?:['’]s|s['’]) (?:[\w-]+ )?(?:position|response|case|account|reply|evidence|submission)\b/i;
const QUOTES_IT = /:\s*$|\bin (?:these|the following) words\b/i;

/** Who is named as saying it, passing over the report's papers and its own parts. */
const reportedBy = (text: string): string | undefined => {
  for (const match of text.matchAll(REPORTED)) {
    const who = match[1] ?? match[2] ?? "";
    const last = who.split(" ").at(-1) ?? "";
    if (!PAPER.test(last) && !STATED_THING.test(last)) return who;
  }
  return undefined;
};

const AUTHOR = new Set(["author_opinion", "author_conclusion", "author_calculation"]);
const NOT_AUTHOR = new Set([
  "reported_party_position",
  "quoted_source",
  "hypothetical",
  "alternative_scenario",
]);
const OPINIONS = new Set([
  "EXPERT_OPINION",
  "EXPERT_CONCLUSION",
  "CAUSATION_POSITION",
  "RESPONSIBILITY_POSITION",
  "ENTITLEMENT_POSITION",
  "VALUATION_POSITION",
]);

/**
 * Models call a plain fact the author's opinion, or a party's account because it names the
 * party. Where the class says fact and the words claim nothing more, it is a fact.
 */
const FACTS = new Set(["FACT_ASSERTION", "REPORTED_FACT", "MEASUREMENT"]);

/** Every claim read in it is a fact, and its words put no view forward as the author's. */
export const isBareFact = ({ text, claims }: ReportSentence): boolean =>
  !OWN_WORDS.test(text) &&
  claims.length > 0 &&
  claims.every(({ claimClass }) => FACTS.has(claimClass));

/** An account one of the parties gives, as the expert reports it. */
export const isPartyAccount = ({ text, claims }: ReportSentence): boolean =>
  !OWN_WORDS.test(text) &&
  (reportedBy(text) !== undefined ||
    (POSITION.test(text) && QUOTES_IT.test(text)) ||
    ((!PART_AS_SUBJECT.test(text) || PUT_FORWARD.test(text)) &&
      claims.some(
        ({ claimClass, adoptionStatus }) =>
          claimClass === "PARTY_POSITION" ||
          (adoptionStatus === "reported_party_position" && !FACTS.has(claimClass)),
      )));

/** How a report ought to be written: "A conclusion should state its limits." */
const ADVICE =
  /^(?:\[[^\]]{1,12}\]\s*)?(?:(?:A|An|The|Any|Each|Every) )?(?:[\w-]+ )??(?:report|conclusion|reader|reviewer)(?:['’]s [\w-]+)?s?(?: (?:on|of|about|for)(?: [\w-]+){1,3}?)? (?:(?:also|always) )?(?:should|must|may|needs?)\b/i;
export const isAdvice = ({ text }: ReportSentence): boolean => ADVICE.test(text);

/** "Scenario A assumes …" states that scenario's premise, not the report's own. */
export const isScenarioPremise = ({ text }: ReportSentence): boolean =>
  /^(?:\[[^\]]{1,12}\]\s*)?(?:Scenario|Option|Alternative) (?:[A-H]|\d{1,2}) assumes\b/.test(text);

export const isAssumption = (sentence: ReportSentence): boolean => {
  if (isScenarioPremise(sentence)) return false;
  return (
    sentence.listedAssumption === true ||
    ASSUMED.test(sentence.text) ||
    sentence.claims.some(
      ({ claimClass, adoptionStatus }) =>
        claimClass === "ASSUMPTION" || adoptionStatus === "author_assumption",
    )
  );
};

/** Six words or fewer with no closing stop: a table's cell, which asserts too little. */
export const isCell = ({ text }: ReportSentence): boolean =>
  text.trim().split(/\s+/).length <= 6 && !/[.!?]["”’)\]\p{Cc}]*\s*$/u.test(text);

export const isInstructed = ({ text }: ReportSentence): boolean =>
  /\b(?:instruct(?:ed|ions?)|asked|told) (?:to|are to|were to)\b[^.]{0,30}\b(?:assume|presume|take)/i.test(
    text,
  );

/** An opinion the expert holds, not one they report, assume or try out. */
export const isOwnOpinion = (sentence: ReportSentence): boolean => {
  if (isPartyAccount(sentence) || isAssumption(sentence)) return false;
  if (OWN_WORDS.test(sentence.text) || JUDGES.test(sentence.text)) return true;
  return sentence.claims.some(
    ({ claimClass, adoptionStatus }) =>
      (AUTHOR.has(adoptionStatus) && !FACTS.has(claimClass)) ||
      (OPINIONS.has(claimClass) && !NOT_AUTHOR.has(adoptionStatus)),
  );
};

/** An opinion by its own words, or one the model gives both an opinion's class and the author. */
export const isPlainlyOpinion = (sentence: ReportSentence): boolean =>
  isOwnOpinion(sentence) &&
  (OWN_WORDS.test(sentence.text) ||
    JUDGES.test(sentence.text) ||
    sentence.claims.some(
      ({ claimClass, adoptionStatus }) => OPINIONS.has(claimClass) && AUTHOR.has(adoptionStatus),
    ));

/** Who gives the account, as far as the words or the model say. */
export function partyOf({ text, claims }: ReportSentence): string {
  const named = reportedBy(text)?.toLowerCase();
  const said = claims.find(({ attributedTo }) => attributedTo !== undefined)?.attributedTo?.name;
  return named ?? said?.toLowerCase() ?? claims[0]?.speaker.name.toLowerCase() ?? "";
}
