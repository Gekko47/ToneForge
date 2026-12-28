/**
 * What each set of rules asks an expert's report to contain (SB-18).
 *
 * All the rule wording is in this file, with where and when it was read, so that a change
 * of rule is a change here and nowhere else. Read the source again before each release.
 */
import type { ReportRuleSet } from "../../core/domain/reportRules";

export interface RuleSource {
  readonly name: string;
  /** Which version, and when it was read. Shown to the author. */
  readonly version: string;
  readonly source: string;
}

export const RULE_SOURCES: Readonly<Record<ReportRuleSet, RuleSource>> = {
  pd35: {
    name: "Practice Direction 35 (England and Wales)",
    version: "Updated 1 October 2023. Read 26 December 2026.",
    source: "https://www.justice.gov.uk/courts/procedure-rules/civil/rules/part35/pd_part35",
  },
  ciarb: {
    name: "CIArb Protocol for party-appointed experts",
    version: "Articles 4 and 8, from a copy not hosted by CIArb. Read 26 December 2026.",
    source:
      "https://www.acerislaw.com/wp-content/uploads/2022/03/CIArb-Guideline-for-Party-Appointed-Tribunal-Appointed-Experts.pdf",
  },
  iba: {
    name: "IBA Rules on the Taking of Evidence 2020",
    version:
      "Article 5(2), from the copy held by the SCC Arbitration Institute. Read 26 December 2026.",
    source: "https://sccarbitrationinstitute.se/ (IBA Rules, adopted 17 December 2020)",
  },
};

/** Practice Direction 35, paragraph 3.3: a report must be verified "in the following form". */
const STATEMENT_OF_TRUTH = [
  "I confirm that I have made clear which facts and matters referred to in this report are within my own knowledge and which are not.",
  "Those that are within my own knowledge I confirm to be true.",
  "The opinions I have expressed represent my true and complete professional opinions on the matters to which they refer.",
  "I understand that proceedings for contempt of court may be brought against anyone who makes, or causes to be made, a false statement in a document verified by a statement of truth without an honest belief in its truth.",
] as const;

/** CIArb Protocol, Article 8: the declaration "shall be in the following form". */
const DECLARATION = [
  "I understand that my duty in giving evidence in this arbitration is to assist the arbitral tribunal decide the issue or issues in respect of which expert evidence is adduced.",
  "I have complied with, and will continue to comply with, that duty.",
  "I confirm that this is my own, impartial and objective, opinion.",
  "I confirm that all matters upon which I have expressed an opinion are within my area of expertise.",
  "I confirm that I have referred to all matters which I regard as relevant to the opinions I have expressed and have drawn to the attention of the arbitral tribunal all matters, of which I am aware, which might adversely affect my opinion.",
  "I confirm that, at the time of providing this written opinion, I consider it to be complete and accurate and constitute my true, professional opinion.",
  "I confirm that if in the course of this arbitration I consider that this opinion requires any correction or modification I will notify the parties and the arbitral tribunal forthwith.",
] as const;

export interface Requirement {
  readonly id: string;
  readonly label: string;
  /** The paragraph of each set of rules that asks for it. */
  readonly rules: Partial<Record<ReportRuleSet, string>>;
  /** A heading that opens the part of the report which answers it. */
  readonly heading?: RegExp;
  /** Words that answer it in the text. */
  readonly words?: RegExp;
  /** Every one of these must be found, anywhere in the report. */
  readonly all?: readonly RegExp[];
  /** Wording the rule sets out in full. */
  readonly form?: readonly string[];
  /** Only then is it needed. Said to the author, who knows whether it applies. */
  readonly onlyIf?: string;
  /** Words that show it is needed. Without them the report gives no reason to ask. */
  readonly when?: RegExp;
}

/** Any of these ways of saying it. */
const anyOf = (...ways: readonly string[]): RegExp => new RegExp(ways.join("|"), "i");

const TEST =
  /\b(?:tests?|tested|experiments?|laboratory|samples?|cores?|measurements?|measured|inspect(?:ed|ions?)|examin(?:ed|ations?)|surveyed)\b/i;

export const REQUIREMENTS: readonly Requirement[] = [
  {
    id: "addressed",
    label: "Addressed to the court",
    rules: { pd35: "3.1" },
    words: anyOf(
      String.raw`\b(?:report|evidence|opinion|statement)\b(?:(?!\b(?:insult|affront|contempt|discourtesy|disservice|misleading|misled)\b)[^.]){0,60}\b(?:to|for|assist|assistance of|help) (?:the |this )?(?:honourable )?(?:[\w&]+ ){0,6}court\b`,
      String.raw`\baddressed to (?:the |this )?(?:honourable )?(?:[\w&]+ ){0,6}court\b`,
      String.raw`^\s*(?:to|in|before):? (?:the |this )?(?:honourable )?(?:[\w&]+ ){0,6}court\b`,
    ),
  },
  {
    id: "name",
    label: "Your full name and address",
    rules: { ciarb: "4.4(a)", iba: "5(2)(a)" },
    // A name is told from other words by its capitals, so case counts here.
    words:
      /\b[Mm]y (?:\w+ )?address\b|\b[Mm]y (?:full )?name is\b.{0,120}\b(?:of|at)\b|\bI,? [A-Z][\w.'’-]+(?: [A-Z][\w.'’-]+){1,3},? (?:of|at) /,
  },
  {
    id: "qualifications",
    label: "Your qualifications and experience",
    rules: { pd35: "3.2(1)", ciarb: "4.4(a)", iba: "5(2)(a)" },
    heading: anyOf(
      String.raw`\b(?:curriculum vitae|cv|r[ée]sum[ée]|qualifications|experience|(?:my|professional) (?:background|career)|about (?:me|the (?:author|expert|writer))|who I am|the (?:expert|author))\b`,
    ),
    words: anyOf(
      String.raw`\bI (?:am|have been) an? (?:[\w-]+ ){0,4}(?:chartered|registered|qualified|consultant|professor|fellow|member|accountant|engineer|surveyor|architect|valuer|planner|physician|surgeon|scientist|specialist)\b`,
      String.raw`\bI am [\w.'’-]+(?: [\w.'’-]+){0,4}, (?:an? )?(?:[\w-]+ ){0,4}(?:chartered|registered|qualified|consultant|professor|fellow|member|accountant|engineer|surveyor|architect|valuer|planner|physician|surgeon|scientist|specialist)\b`,
      String.raw`\bI (?:hold|have|obtained|gained|took) (?:an?|the|my) (?:\w+ ){0,4}(?:degree|diploma|doctorate|qualification|masters?|phd)\b`,
      String.raw`\bI (?:have )?(?:\w+ )?(?:qualified|trained|graduated|practi[sc]ed?|speciali[sz]ed?)\b`,
      String.raw`\bI have (?:\w+[ -]){1,4}years\b`,
      String.raw`\b(?:curriculum vitae|cv)\b`,
      String.raw`\bmy (?:\w+ )?(?:qualifications|experience|career)\b`,
    ),
  },
  {
    id: "relationships",
    label: "Any relationship with the parties, their lawyers or the tribunal",
    rules: { ciarb: "4.4(b)", iba: "5(2)(a)" },
    heading: anyOf(String.raw`\b(?:conflicts?|relationships?|connections?)\b`),
    words: anyOf(
      String.raw`\b(?:relationships?|connections?|interest|dealings|links?|ties|(?:acted|worked|instructed|employed|engaged|advised)(?: for| by)?)\b[^.]{0,80}\b(?:part(?:y|ies)|sides?|tribunal|counsel|solicitors?|lawyers?|advis[eo]rs?|witness(?:es)?|claimant|respondent|defendant)\b`,
      String.raw`\bno (?:\w+ )?conflicts?\b`,
      String.raw`\bI (?:do not )?know (?:no one|nobody|none|neither|any)\b[^.]{0,60}\b(?:part(?:y|ies)|sides?|tribunal|counsel|solicitors?|lawyers?|advis[eo]rs?|witness(?:es)?|claimant|respondent|defendant)\b`,
    ),
  },
  {
    id: "independence",
    label: "A statement that you are independent",
    rules: { iba: "5(2)(c)" },
    heading: anyOf(String.raw`\bindependen(?:ce|t)\b`),
    words: anyOf(String.raw`\b(?:I|my|me)\b[^.]{0,80}\bindependen(?:t|tly|ce)\b`),
  },
  {
    id: "instructions",
    label: "What you were instructed to do",
    rules: { pd35: "3.2(3)", ciarb: "4.4(c)", iba: "5(2)(b)" },
    heading: anyOf(
      String.raw`\b(?:instructions?|terms of reference|appointment|(?:questions|issues) (?:put|asked|for me|to be)|what I (?:was|am|have been) asked)\b`,
    ),
    words: anyOf(
      String.raw`\bI (?:am|was|have been) (?:\w+ )?(?:instructed|asked|appointed|retained|engaged|requested|commissioned)\b`,
      String.raw`\bmy (?:instructions|brief|appointment)\b`,
      String.raw`\bI have received instructions\b`,
      String.raw`\b(?:letters?|terms) of (?:instructions?|engagement|appointment|reference)\b`,
      String.raw`\b(?:wrote|written|put|set|sent)\b[^.]{0,30}\bme\b[^.]{0,60}\bquestions?\b`,
      String.raw`\bquestions? (?:put|asked|set)\b`,
    ),
  },
  {
    id: "fees",
    label: "How you are paid",
    rules: { ciarb: "4.4(c)" },
    heading: anyOf(String.raw`\b(?:fees?|remuneration)\b`),
    words: anyOf(
      String.raw`\bmy (?:\w+ )?(?:fees?|remuneration|charges?|rate)\b`,
      String.raw`\bI (?:charge|bill|am (?:being )?(?:paid|remunerated))\b`,
      String.raw`\bpaid\b[^.]{0,40}\b(?:hour|day|rate|time)\b`,
      String.raw`\b(?:hourly|daily) rate\b`,
    ),
  },
  {
    id: "sources",
    label: "The documents and literature you relied on",
    rules: { pd35: "3.2(2)", ciarb: "4.4(j)", iba: "5(2)(e)" },
    heading: anyOf(
      String.raw`\b(?:documents?|papers|bundles?|sources?|materials?|information|literature|references|bibliography|evidence|what I have (?:read|seen))\b(?!.*\bopinion\b)`,
    ),
    words: anyOf(
      String.raw`\b(?:documents?|papers|bundles?|files?|materials?|sources?|literature|information|records|accounts|reports?|drawings|programmes?|statements?|photographs?|correspondence)\b.{0,60}\b(?:I (?:have |was |had )?(?:\w+ )?(?:relied|considered|reviewed|seen|read|been|sent|given|shown|provided|used)|relied (?:on|upon)|listed (?:in|at))\b`,
      String.raw`\bI (?:have |was |had )?(?:\w+ )?(?:relied (?:on|upon)|read|reviewed|considered|been (?:sent|given|shown|provided with)|sent|given|shown|provided with|seen)\b.{0,60}\b(?:documents?|papers|bundles?|files?|materials?|sources?|literature|information|records|accounts|reports?|drawings|programmes?|statements?|photographs?|correspondence)\b`,
      String.raw`\b(?:lists?|sets out) (?:everything|all|what|the)\b.{0,40}\b(?:I|me|relied|seen|read)\b`,
    ),
  },
  {
    id: "facts",
    label: "The facts your opinion rests on",
    rules: { pd35: "3.2(3)", ciarb: "4.4(e), (f)", iba: "5(2)(d)" },
    heading: anyOf(
      String.raw`\b(?:facts?|factual|background|chronology|history|events|what happened|undisputed|the (?:project|building|property|works|claim|defects?|accident|incident|contract|parties|site|damage|loss))\b`,
    ),
    words: anyOf(
      String.raw`\bthe (?:\w+ )?facts (?:are|were|on which|upon which|I have|set out|below)\b`,
    ),
  },
  {
    id: "assumptions",
    label: "The assumptions you made or were given",
    rules: { ciarb: "4.4(e), (f)" },
    heading: anyOf(String.raw`\bassum(?:ptions?|ed)\b`),
    words: anyOf(
      String.raw`\bI (?:\w+ )?(?:assumed?|presumed?)\b`,
      String.raw`\bassumptions?\b[^.]{0,40}\b(?:are|is|I|made|below)\b`,
      String.raw`\bI made\b[^.]{0,30}\bassumptions?\b`,
      String.raw`\binstructed to (?:assume|take)\b`,
      String.raw`\bon the (?:assumption|footing)\b`,
      String.raw`\bI have taken (?:it|the|that|as)\b`,
    ),
  },
  {
    id: "knowledge",
    label: "Which facts are within your own knowledge",
    rules: { pd35: "3.2(4)" },
    heading: anyOf(String.raw`\bown knowledge\b`),
    words: anyOf(
      String.raw`\b(?:my|own) (?:own |direct |personal )*(?:knowledge|observations?)\b`,
      String.raw`\b(?:at )?first[- ]hand\b`,
      String.raw`\b(?:saw|seen|observed|know|known|witnessed)\b[^.]{0,20}\b(?:myself|personally)\b`,
      String.raw`\bpersonally (?:saw|seen|observed|know)\b`,
    ),
  },
  {
    id: "tests",
    label: "Who carried out each test or inspection, and whether you supervised it",
    rules: { pd35: "3.2(5)" },
    onlyIf: "you rely on a test, measurement or inspection",
    when: TEST,
    // The name of the person is a capital letter, so case counts here.
    words: new RegExp(
      [
        String.raw`\b(?:[Tt]ests?|testing|experiments?|samples?|sampling|cores?|measurements?|readings|inspections?|examinations?|surveys?|analysis)\b[^.]{0,80}\b(?:by|under) (?!the (?:contract|specification|end|date|time)\b)(?:me\b|my\b|the\b|an?\b|[A-Z])`,
        String.raw`\bI (?:\w+ )?(?:inspected|examined|measured|tested|surveyed|carried out|sampled|took)\b`,
        String.raw`\b[A-Z][\w’'-]+ (?:ran|did|took|made|carried out|performed|conducted) (?:\w+ ){0,4}(?:tests?|testing|experiments?|samples?|sampling|cores?|measurements?|readings|inspections?|examinations?|surveys?|analysis)\b`,
      ].join("|"),
    ),
  },
  {
    id: "method",
    label: "The method you used",
    rules: { ciarb: "4.4(g)", iba: "5(2)(e)" },
    heading: anyOf(
      String.raw`\b(?:method(?:ology|s)?|approach|basis of (?:the )?(?:valuation|assessment|analysis)|how I\b.*|my analysis)\b`,
    ),
    words: anyOf(
      String.raw`\b(?:my|the) (?:\w+ )?(?:method(?:ology)?|approach) (?:I|is|was|has|follows)\b`,
      String.raw`\bI (?:\w+ )?(?:used|adopted|applied|followed) (?:an?|the) (?:[\w-]+ ){0,6}(?:method|analysis|approach|comparison|technique|valuation|model|procedure)\b`,
      String.raw`\bI (?:\w+ )?(?:compared|calculated|modelled|analysed|worked out)\b`,
    ),
  },
  {
    id: "range",
    label: "The range of opinion, and why you hold yours",
    rules: { pd35: "3.2(6)" },
    onlyIf: "other experts could reasonably differ",
    heading: anyOf(String.raw`\brange of (?:\w+ )?(?:opinions?|views?)\b`),
    words: anyOf(
      String.raw`\brange of (?:\w+ )?(?:opinions?|views?)\b`,
      String.raw`\b(?:other|others|another|reasonable|some|many|most|not (?:all|every)) (?:\w+ )?(?:experts?|engineers?|surveyors?|accountants?|valuers?|practitioners?|people|specialists?|in my field)\b[^.]{0,40}\b(?:may|might|could|would|take|hold|differ|disagree|prefer|think|say|agree)\b`,
      String.raw`\b(?:opinions?|views?|thinking)\b[^.]{0,40}\b(?:differs?|divided|var(?:y|ies)|split)\b`,
      String.raw`\b(?:differing|different|competing) (?:opinions?|views?)\b`,
      String.raw`\bno consensus\b`,
    ),
  },
  {
    id: "limits",
    label: "Any limit on your opinion",
    rules: { pd35: "3.2(8)", ciarb: "4.4(h)" },
    onlyIf: "you cannot give an opinion without a limit, or could not reach one",
    heading: anyOf(
      String.raw`\b(?:limitations?|limits|reservations?|caveats?|qualifications? to)\b`,
    ),
    words: anyOf(
      String.raw`\b(?:opinion|report|assessment|view|conclusions?)\b[^.]{0,30}\b(?:subject to|provisional|limited|qualified|incomplete|interim)\b`,
      String.raw`\bI (?:may|might|will|would|reserve the right to) (?:need to |have to |wish to |want to )?(?:revise|review|reconsider|amend|change|revisit)\b`,
      String.raw`\bI (?:cannot|can not|could not|can only|am (?:not able|unable)|was unable|have not been able)\b[^.]{0,30}\b(?:say|give|form|reach|express|determine|offer|tell|exclude|confirm)\b`,
      String.raw`\b(?:not|un)(?: been)? ?possible\b[^.]{0,20}\bto (?:say|give|form|reach|determine|confirm)\b`,
    ),
  },
  {
    id: "expertise",
    label: "Anything outside your expertise",
    rules: { ciarb: "4.4(i)" },
    onlyIf: "a question falls outside your expertise",
    words: anyOf(
      String.raw`\b(?:outside|beyond|not within|not in|not) my (?:\w+ )?(?:field|expertise|area|discipline|competence|speciality|specialism)\b`,
      String.raw`\b(?:is|are) (?:not )?(?:a )?(?:matters?|questions?) (?:of law\b|for (?:others|another|the (?:court|tribunal|judge)|lawyers|an?\b))`,
      String.raw`\bnot (?:one )?for me\b`,
    ),
  },
  {
    id: "conclusions",
    label: "A summary of your conclusions",
    rules: { pd35: "3.2(7)", ciarb: "4.4(g)", iba: "5(2)(e)" },
    heading: anyOf(
      String.raw`\b(?:summary|conclusions?|overview|answers?|in (?:short|brief)|my (?:opinions?|findings))\b`,
    ),
    words: anyOf(
      String.raw`\b(?:in summary|to summarise|in short|in brief)\b`,
      String.raw`\bmy (?:conclusions|answers|main opinions)\b[^.]{0,20}\b(?:are|is|may be|follow)\b`,
    ),
  },
  {
    id: "duty",
    label: "That you understand your duty to the court and have complied with it",
    rules: { pd35: "3.2(9)(a)" },
    all: [
      /\b(?:understand|understood|aware of|know)\b[^.]{0,40}\b(?:duty|duties)\b[^.]{0,40}\bcourt\b/i,
      /\bcompl(?:y|ied)\b/i,
    ],
  },
  {
    id: "aware",
    label: "That you know Part 35, this practice direction and the 2014 Guidance",
    rules: { pd35: "3.2(9)(b)" },
    all: [
      /\bpart 35\b/i,
      /\bpractice direction\b/i,
      /\bguidance for the instruction of experts\b/i,
    ],
  },
  {
    id: "truth",
    label: "The statement of truth, in the form set out",
    rules: { pd35: "3.3" },
    form: STATEMENT_OF_TRUTH,
  },
  {
    id: "declaration",
    label: "The expert's declaration, in the form set out",
    rules: { ciarb: "4.4(k) and 8" },
    form: DECLARATION,
  },
  {
    id: "belief",
    label: "That you genuinely believe the opinions you give",
    rules: { iba: "5(2)(g)" },
    words: anyOf(
      String.raw`\b(?:genuine|honest|true|sincere)(?:ly)? (?:\w+ )?(?:belie(?:f|ve)|held?)\b`,
      String.raw`\b(?:believe|hold|held|opinions?|views?)\b[^.]{0,40}\b(?:genuinely|honestly|truly|sincerely)\b`,
      String.raw`\btrue(?:,| and complete)? professional opinions?\b`,
    ),
  },
  {
    id: "signed",
    label: "Your signature, with the date and place",
    rules: { ciarb: "4.4(l)", iba: "5(2)(h)" },
    words: anyOf(String.raw`^.{0,60}\b(?:signed|signature)\b.{0,100}$`),
  },
  {
    id: "translated",
    label: "The original language, and the language you will give evidence in",
    rules: { iba: "5(2)(f)" },
    onlyIf: "the report has been translated",
    when: /\btranslat(?:ed|ion) of (?:this|my) report\b|\bthis report (?:was|has been|is) (?:\w+ )?translat/i,
    words: anyOf(
      String.raw`\boriginally (?:written|prepared|drafted)\b`,
      String.raw`\boriginal (?:language|version|is in)\b`,
      String.raw`\bgive (?:my )?(?:evidence|testimony) in [A-Z]`,
    ),
  },
  {
    id: "authors",
    label: "Which author wrote which part",
    rules: { iba: "5(2)(i)" },
    onlyIf: "more than one person signs it",
    words: anyOf(
      String.raw`\b(?:sections?|parts?|chapters?|paragraphs?)\b[^.]{0,60}\b(?:written|prepared|drafted) by\b`,
      String.raw`\bI (?:wrote|prepared|drafted)\b[^.]{0,40}\b(?:sections?|parts?|chapters?)\b`,
    ),
  },
];
