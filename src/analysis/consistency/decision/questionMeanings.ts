/**
 * What each decision question means, in the words the model is given.
 *
 * `ask` is worded so that "true" is exactly what the code does with a true
 * answer: `deterministicEvaluationResolver` answers the same questions locally,
 * and `dDerivation` turns them into an outcome. Some question ids read the other
 * way round (`E-UPDATE-SUPERSEDES` is true when nothing was superseded), so the
 * wording follows the code and never the id. The examples are the nearest pair
 * that should get different answers. Raise `QUESTION_SET_VERSION` and the
 * decision cache version when a meaning changes.
 */
import type { ConsistencyCheckId } from "../contracts/registry";
import type { EQuestion } from "../comparison/deterministicEvaluationResolver";

interface BinaryMeaning {
  readonly ask: string;
  readonly whenTrue: string;
  readonly whenFalse: string;
}

interface ChoiceMeaning {
  readonly ask: string;
  /** Each permitted answer with an example of it. */
  readonly options: Readonly<Record<string, string>>;
}

export const BINARY_MEANINGS = {
  "E-ENTITY-SAME": {
    ask: "Are both statements about the same party, item or part of the works?",
    whenTrue: '"the main contractor" and "Acme Ltd", where the report says Acme is the contractor',
    whenFalse: '"the north tower" and "the south tower"',
  },
  "E-EVENT-SAME": {
    ask: "Are both statements about the same event?",
    whenTrue: '"practical completion" and "the date the works were certified complete"',
    whenFalse: '"the first site meeting" and "the second site meeting"',
  },
  "E-PREDICATE-COMPARABLE": {
    ask: "Do both statements give the same attribute, so that one could be checked against the other?",
    whenTrue: "both give the length of the delay",
    whenFalse: "one gives the length of the delay and the other gives its cost",
  },
  "E-SCOPE-SAME": {
    ask: "Do both statements cover the same extent?",
    whenTrue: '"all piling" and "the whole of the piling works"',
    whenFalse: '"all piling" and "piling on grid lines A to C"',
  },
  "E-SCENARIO-SAME": {
    ask: "Do both statements describe the same case?",
    whenTrue: "both describe what actually happened",
    whenFalse:
      "one describes what happened and the other what would have happened without the event",
  },
  "E-ATTRIBUTION-COMPATIBLE": {
    ask: "Do both statements give the position of the same person or party?",
    whenTrue: "both are the expert's own opinion",
    whenFalse: "one is the expert's opinion and the other is what a party claims",
  },
  "E-MODALITY-COMPATIBLE": {
    ask: "Are both statements put forward in the same way: as fact, assumption, forecast or condition?",
    whenTrue: "both are stated as fact",
    whenFalse: "one is stated as fact and the other as an assumption the expert was told to make",
  },
  "E-TEMPORAL-COMPARABLE": {
    ask: "Do both statements concern the same date or period?",
    whenTrue: "both describe progress in March 2024",
    whenFalse: "one is a forecast made in March and the other is the result recorded in June",
  },
  "E-BASIS-SAME": {
    ask: "Do both statements rest on the same contract term?",
    whenTrue: "both rely on clause 2.29",
    whenFalse: "one relies on clause 2.29 and the other on clause 4.21",
  },
  "E-VALUE-INCOMPATIBLE": {
    ask: "After converting units and allowing for stated rounding, is it impossible for both values to be right?",
    whenTrue: '"£1.2 million" and "£1.4 million" for the same sum',
    whenFalse: '"about £1.2 million" and "£1,204,000" for the same sum',
  },
  "E-QUALIFIER-RECONCILES": {
    ask: "Are both statements qualified in the same way?",
    whenTrue: 'both are given "subject to further disclosure"',
    whenFalse: 'one is unconditional and the other is "subject to further disclosure"',
  },
  "E-EVIDENCE-SUFFICIENT": {
    ask: "Do the two quoted passages say enough to compare the statements?",
    whenTrue: "each passage states its figure and what the figure measures",
    whenFalse: 'one passage says only "as noted above"',
  },
  "E-UPDATE-SUPERSEDES": {
    ask: "Do both statements still stand, with neither presented as replacing the other?",
    whenTrue: "both are given as the expert's current opinion",
    whenFalse: 'one says "I have revised my earlier figure of 40 days"',
  },
  "E-PROGRAMME-BASIS-SAME": {
    ask: "Are both statements measured against the same programme and revision?",
    whenTrue: "both use the accepted baseline programme, revision C",
    whenFalse: "one uses revision C and the other the as-built programme",
  },
  "E-DATA-DATE-COMPARABLE": {
    ask: "Do both statements use the same programme data date, or dates that agree as far as they are given?",
    whenTrue: '"1 May 2024" and "May 2024"',
    whenFalse: '"1 May 2024" and "1 June 2024"',
  },
  "E-ANALYSIS-WINDOW-SAME": {
    ask: "Do both statements cover the same analysis window, with the same start and end?",
    whenTrue: "both cover January to March 2024",
    whenFalse: "one covers January to March 2024 and the other January to June 2024",
  },
  "E-CRITICALITY-INCOMPATIBLE": {
    ask: "Is it impossible for both statements about the critical path to be right?",
    whenTrue: "one says the activity was critical and the other that it had 20 days of float",
    whenFalse: "one says it was critical in March and the other that it was not critical in June",
  },
  "E-CONCURRENCY-RECONCILES": {
    ask: "Do both statements give the same position on concurrent delay?",
    whenTrue: "both say the two delays were concurrent",
    whenFalse: "one says the delays were concurrent and the other that they were not",
  },
  "E-MEASUREMENT-BASIS-SAME": {
    ask: "Are both statements measured by the same method?",
    whenTrue: "both use time impact analysis",
    whenFalse: "one uses time impact analysis and the other as-planned against as-built",
  },
  "E-VALUATION-PERIOD-SAME": {
    ask: "Are both sums valued over the same period?",
    whenTrue: "both value January to June 2024",
    whenFalse: "one values January to June 2024 and the other the whole contract",
  },
  "E-CURRENCY-COMPATIBLE": {
    ask: "Are both sums in the same currency?",
    whenTrue: '"£500" and "GBP 500"',
    whenFalse: '"£500" and "€500"',
  },
  "E-INCLUSIONS-SAME": {
    ask: "Do both sums include and leave out the same things, such as tax, overheads and profit?",
    whenTrue: "both exclude VAT",
    whenFalse: "one includes overheads and profit and the other does not",
  },
  "E-STATUS-MUTUALLY-EXCLUSIVE": {
    ask: "Do the statements give one thing two states it cannot have at the same time?",
    whenTrue: '"the notice was served" and "no notice was served"',
    whenFalse: '"the notice was served" and "the notice was disputed"',
  },
  "E-SCOPE-EXCEPTION": {
    ask: "Does one statement say something holds in every case while the other gives a case where it does not?",
    whenTrue: '"every drawing was issued late" and "drawing A101 was issued on time"',
    whenFalse: '"most drawings were issued late" and "drawing A101 was issued on time"',
  },
  "E-SUBSTANTIVE-CONFLICT": {
    ask: "Reading both statements in full, is it impossible for both to be true?",
    whenTrue: '"the works finished on 3 May" and "the works were still incomplete on 10 May"',
    whenFalse: '"the works finished on 3 May" and "the works finished later than planned"',
  },
} as const satisfies Partial<Record<EQuestion, BinaryMeaning>>;

/** In C3 a date is the fact being compared, so different dates for one thing conflict. */
const DATE_CHECK_MEANING: BinaryMeaning = {
  ask: "Can both dates be right?",
  whenTrue: "one is the planned completion date and the other the actual one",
  whenFalse: "both give the actual completion date, as 3 May and as 10 May",
};

export const CHOICE_MEANINGS = {
  "E-DEFINITION-INCOMPATIBLE": {
    ask: "How is the term used in the two statements?",
    options: {
      compatible: '"the Works" means the whole project in both',
      incompatible: '"the Works" is defined as the whole project, then used for the piling only',
      unclear: "the passages do not show what the term means",
    },
  },
  "E-REFERENCE-SUPPORTS-CLAIM": {
    ask: "What does the source, as this document describes it, do to the statement that cites it?",
    options: {
      supports: "the letter is said to give 14 days' notice, and the statement says 14 days",
      contradicts: "the letter is said to give 7 days' notice, and the statement says 14 days",
      neutral: "the letter is described, but not on this point",
      unclear: "the passages do not say what the source contains",
    },
  },
  "E-SECTION-FULFILS-PROMISE": {
    ask: "Does the section do what it says it will do?",
    options: {
      fulfils: "it says it will value each variation, and it does",
      partial: "it says it will value each variation, and it leaves some out",
      contradicts: "it says it will value each variation, and it declines to value any",
      unclear: "it does not say what it will do, or the passages do not show it",
    },
  },
} as const satisfies Partial<Record<EQuestion, ChoiceMeaning>>;

export type BinaryQuestion = keyof typeof BINARY_MEANINGS;
export type ChoiceQuestion = keyof typeof CHOICE_MEANINGS;

export function binaryPrompt(question: BinaryQuestion, checkId?: ConsistencyCheckId): string {
  const { ask, whenTrue, whenFalse }: BinaryMeaning =
    question === "E-TEMPORAL-COMPARABLE" && checkId === "C3"
      ? DATE_CHECK_MEANING
      : BINARY_MEANINGS[question];
  return `${ask} True, for example: ${whenTrue}. False, for example: ${whenFalse}.`;
}

export function choicePrompt(question: ChoiceQuestion): string {
  const { ask, options }: ChoiceMeaning = CHOICE_MEANINGS[question];
  const examples = Object.entries(options).map(([option, example]) => `${option}: ${example}`);
  return `${ask} For example, ${examples.join("; ")}.`;
}

/** The choice answers that point to a conflict, as `holds` in the outcome rules. */
const CONFLICT_ANSWERS: ReadonlySet<unknown> = new Set(["incompatible", "contradicts", "partial"]);

/** Whether a model's answer makes its question hold. "partial" is a possible conflict. */
export function answerHolds(answer: unknown): boolean {
  return answer === true || CONFLICT_ANSWERS.has(answer);
}
