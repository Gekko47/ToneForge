/** Whether statements that a model put under one subject seem, by their own words, to share it. */
import { subjectWords } from "../checks/primitives";

/** Found in any two sentences of a report, whatever each is about. */
const SAID_OF_ANYTHING =
  /^(?:.{1,3}|same|been|from|than|rather|exactly|date|report|required?|january|february|march|april|may|june|july|august|september|october|november|december|[^a-z]*)$/u;

/** UNCALIBRATED: the share of the shorter statement's words that the other must hold. */
const LEAST_SHARED = 1 / 3;

export function shareASubject(quotes: readonly string[]): boolean {
  const [first, ...others] = quotes.map(
    (quote) => new Set(subjectWords(quote).filter((word) => !SAID_OF_ANYTHING.test(word))),
  );
  if (first === undefined) return false;
  return others.some((words) => {
    const shared = [...words].filter((word) => first.has(word)).length;
    return shared > 0 && shared >= Math.min(words.size, first.size) * LEAST_SHARED;
  });
}
