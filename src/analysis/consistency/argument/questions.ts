/** SB-14 and SB-8: each question the expert was asked, and where it is answered. */
import type { ArgumentFinding, AskedQuestion } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf, remember } from "./related";
import { isOwnOpinion, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

/** The likeliest sentences are offered, opinions before the rest. */
const MOST_OPINIONS = 20;
const MOST_OTHERS = 10;

const WHERE_ASKED =
  /\b(?:instructions?|instructed|issues?|questions?|scope|terms of reference|brief|matters)\b/i;
const NUMBERING = /^\s*(?:\(?(?:\d{1,3}(?:\.\d+)*|[a-z]|[ivx]+)[.)]\s*|[-•–]\s*)?/i;
const ASKS = /^(?:whether|what|how|when|why|who|which|to what extent|the extent to which)\b/i;
const ASKED_TO =
  /\bI (?:have been|was|am) (?:asked|instructed) (?:whether|what|how|when|why|which|to (?!assume)(?:advise|consider|assess|calculate|determine|identify|comment|state|establish|give|value|say|answer|explain)\b)/i;

/** "I am to answer two questions." only introduces them. */
const INTRODUCES =
  /\b(?:answer|address|consider|respond to|deal with) (?:the |these |those )?(?:\w+ ){0,2}(?:questions|issues|matters)(?: (?:set out|listed|stated|given|posed|put|below|above|in)\b[^?]*)?[.:]?$/i;

/** A question set out in the instructions, or a sentence that says what was asked. */
function asks({ text, section }: ReportSentence): boolean {
  const words = text.replace(NUMBERING, "");
  if (words.endsWith(":") || INTRODUCES.test(words.trim())) return false;
  if (ASKED_TO.test(words)) return true;
  // In a list of what was asked, every numbered line was asked, however it is worded.
  return (
    WHERE_ASKED.test(section) &&
    (words.endsWith("?") || ASKS.test(words) || /^\s*\(?(?:\d{1,3}|[a-z]|[ivx]+)[.)]\s/i.test(text))
  );
}

export function questionsIn(input: ArgumentInput): ReportSentence[] {
  return input.sentences.filter(
    (sentence) =>
      asks(sentence) ||
      (!INTRODUCES.test(sentence.text.trim()) &&
        input.questions.some(({ start, end }) => start < sentence.end && end > sentence.start)),
  );
}

/** "(Q3)", "Question 3", "Issue 3", "(3)" or "3." at the head of a question. */
const LABEL = /^\s*(?:\(?(Q|Question|Issue)\.? ?(\d{1,3})\b|\((\d{1,3})\)|(\d{1,3})[.)]\s)/i;
const LEFT_OPEN =
  "(?:(?:is|remains|has been)(?: (?:still|also))? (?:(?:partly |partially )?unanswered|open(?! to\\b)|outstanding|not (?:been )?(?:(?:fully|separately|yet) )?answered)|has (?:not been (?:(?:fully|separately) )?answered|no separate answer))";
/** The author's own word that they have not answered, or not yet. */
const NOT_DONE =
  "I (?:(?:have been|am)(?: \\w+ly)? unable to|(?:am|have) not (?:yet )?(?:been )?able to|cannot(?: yet)?|can ?not(?: yet)?|have not(?: yet)?) (?:yet )?(?:answer(?:ed)?|address(?:ed)?|deal(?:t)? with)";
/** What may follow and still leave it unanswered: not "with a simple yes", or "until May". */
const AND_NO_MORE =
  "(?=\\s*(?:[.;]|$|,? (?:on|without|because|as|at (?:this|present)|yet|fully|in full|for want|here)\\b))";

/** Every way of saying that the question with this label is still open. */
function openWords(label: string): RegExp {
  return new RegExp(
    [
      String.raw`${label} ${LEFT_OPEN}\b`,
      String.raw`\bno separate answer (?:is given )?(?:to|for) ${label}`,
      String.raw`\b${NOT_DONE} ${label}${AND_NO_MORE}`,
      // Said to come later, so it is not answered here.
      String.raw`\bI will (?:answer|address|deal with) ${label}[^.;]*\b(?:later|supplementary|further report|in due course|separate report)\b`,
      String.raw`\b(?:my|the) answer to ${label} (?:is|remains) (?:still )?(?:incomplete|provisional|outstanding|to follow)\b`,
    ].join("|"),
    "i",
  );
}
/** "… but I answer it below", "the answer is in Section 4": it is answered after all. */
const ANSWERED_ELSEWHERE =
  /\bbut\b[^.]*\b(?:answer(?:ed|s)?|do so|is dealt with)\b|\b(?:below|above)\b|\b(?:is|has been) (?:now )?(?:closed|answered)\b|\bnow (?:closed|answered)\b|\b(?:in|at) (?:Section|Paragraph|Appendix) [A-Z\d]/i;

/** The report's own word that the question with this label is not answered. */
function saidOpen(
  question: ReportSentence,
  questions: readonly ReportSentence[],
  sentences: readonly ReportSentence[],
): ReportSentence | undefined {
  const read = ({ text }: ReportSentence): [kind: string, number: string] | undefined => {
    const [, word = "", worded, bracketed, plain] = LABEL.exec(text) ?? [];
    const number = worded ?? bracketed ?? plain;
    return number === undefined ? undefined : [word.toLowerCase(), number];
  };
  const own = read(question);
  if (own === undefined) return undefined;
  const [kind, number] = own;
  // Two questions with one number: nothing says which is meant.
  if (questions.some((other) => other !== question && read(other)?.[1] === number))
    return undefined;
  const words =
    kind === "issue" ? "Issue" : kind === "" ? "(?:Question|Issue|Q)" : "(?:Question|Q)";
  const said = openWords(String.raw`\b${words}\.? ?${number}\b(?![.,]\d)\)?`);
  return sentences.find(
    (sentence) =>
      !questions.includes(sentence) &&
      said.test(sentence.text) &&
      !ANSWERED_ELSEWHERE.test(sentence.text) &&
      !isPartyAccount(sentence),
  );
}

export function planQuestions(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan<{ findings: ArgumentFinding[]; questions: AskedQuestion[] }> {
  const asked = new Set(questions);
  const sections = new Set(questions.map(({ sectionId }) => sectionId));
  const usable = oneOf(
    input.sentences.filter((sentence) => !asked.has(sentence) && !sections.has(sentence.sectionId)),
  );
  const opinion = remember(isOwnOpinion);
  const held = (sentence: ReportSentence): boolean => usable(sentence) && opinion(sentence);
  // An answer need not say that it is an opinion.
  const others = (sentence: ReportSentence): boolean =>
    usable(sentence) && !opinion(sentence) && !isPartyAccount(sentence);
  const rows = questions.map((question) => ({
    question,
    answers: compare(`answers-${question.id}`, "answers", question.text, [
      ...input.related(question, held, { limit: MOST_OPINIONS, atLeast: 0 }),
      ...input.related(question, others, { limit: MOST_OTHERS }),
    ]),
  }));
  return {
    tasks: rows.flatMap(({ answers }) => answers.tasks),
    read: (given) => {
      const open = new Map<string, ReportSentence>();
      const read = rows.map(({ question, answers }): AskedQuestion => {
        const found = answers.matches(given);
        const statement = saidOpen(question, questions, input.sentences);
        const key = findingKey("unanswered", question.text);
        if (statement !== undefined) open.set(key, statement);
        const known = found !== undefined && (found.length > 0 || input.complete);
        return {
          key,
          place: placeOf(question),
          answers: (found ?? []).map((sentence) => placeOf(sentence, true)),
          state:
            statement !== undefined
              ? "notFound"
              : !known
                ? "unknown"
                : found.length > 0
                  ? "answered"
                  : "notFound",
        };
      });
      return {
        questions: read,
        findings: read
          .filter(({ state }) => state === "notFound")
          .map(({ key, place }) => {
            const statement = open.get(key);
            return {
              key,
              check: "unanswered",
              priority: "high",
              headline:
                statement === undefined
                  ? "No answer found to this question"
                  : "The report says this question is not fully answered",
              summary:
                statement === undefined
                  ? "No opinion was found in the report that answers this."
                  : "The report itself says that this is still open.",
              whyItMatters: "The court expects an answer to each question you were asked.",
              places: statement === undefined ? [place] : [place, placeOf(statement)],
            };
          }),
      };
    },
  };
}
