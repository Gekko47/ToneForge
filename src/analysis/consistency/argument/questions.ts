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
      const read = rows.map(({ question, answers }): AskedQuestion => {
        const found = answers.matches(given);
        const known = found !== undefined && (found.length > 0 || input.complete);
        return {
          key: findingKey("unanswered", question.text),
          place: placeOf(question),
          answers: (found ?? []).map((sentence) => placeOf(sentence, true)),
          state: !known ? "unknown" : found.length > 0 ? "answered" : "notFound",
        };
      });
      return {
        questions: read,
        findings: read
          .filter(({ state }) => state === "notFound")
          .map(({ key, place }) => ({
            key,
            check: "unanswered",
            priority: "high",
            headline: "No answer found to this question",
            summary: "No opinion was found in the report that answers this.",
            whyItMatters: "The court expects an answer to each question you were asked.",
            places: [place],
          })),
      };
    },
  };
}
