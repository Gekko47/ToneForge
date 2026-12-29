/**
 * The parts of a statement that limit what it says: whose words they are, which part of
 * the matter, and who is named. Checks compare two statements only where these agree.
 */
import { MONTH } from "../normalisation/periods";

export const unquoted = (text: string): string => text.replace(/“[^”]*”|"[^"]*"/g, "");

export const NEGATOR = /\b(?:not|no|never|none|neither|nor|nobody|nothing|cannot)\b|n[’']t\b/i;

/** Words a noun phrase does not run through. */
const BOUNDARY = new Set(
  "a about account accounted accounts added against alone also an and are arose as at attributable be bear bears been being both but by can cannot caused causes contributed could did do does due during for from had has have he his i if in into is it its may might must no nor not of on one only or our over partly resulted resulting she should since solely than that the their then these they this those to under was we were when where which while who whom whose will with would wholly entirely".split(
    " ",
  ),
);
const DETERMINER = /^(?:the|a|an|its|his|her|their|this|that)$/i;
const POSSESSIVE = /(?:['’]s|s['’])$/;

export interface Named {
  /** The head noun, or the owner where one is named: "the architect's late drawings". */
  readonly head: string;
  readonly owned: boolean;
}

const bare = (word: string): string => word.replace(POSSESSIVE, "").toLowerCase();

function namedIn(words: readonly string[], head: string | undefined): Named | undefined {
  const owner = words.find((word) => POSSESSIVE.test(word));
  const found = owner ?? head;
  return found === undefined ? undefined : { head: bare(found), owned: owner !== undefined };
}

const WORD = /[A-Za-z][\w'’-]*|[^\sA-Za-z]+/g;
const endsPhrase = (token: string): boolean =>
  !/^[A-Za-z]/.test(token) || BOUNDARY.has(token.toLowerCase());

/** The noun phrase that starts the text. */
export function phraseAfter(text: string): Named | undefined {
  const tokens = text.match(WORD) ?? [];
  const from = tokens.findIndex((token) => !DETERMINER.test(token));
  const rest = tokens.slice(Math.max(from, 0));
  const to = rest.findIndex(endsPhrase);
  const words = to < 0 ? rest : rest.slice(0, to);
  return namedIn(words, words.at(-1));
}

/** Verbs and their helpers that stand between a subject and the word that was found. */
const BEFORE_VERB =
  /^(?:is|are|was|were|be|been|being|has|have|had|must|should|may|might|can|will|would|could|do|does|did|alone|also|wholly|solely|entirely|exclusively|only|therefore)$/i;

/** The noun phrase that ends the text, passing over helping verbs. */
export function phraseBefore(text: string): Named | undefined {
  const tokens = [...(text.match(WORD) ?? [])].reverse();
  const from = tokens.findIndex((token) => !BEFORE_VERB.test(token));
  const rest = from < 0 ? [] : tokens.slice(from);
  const to = rest.findIndex((token) => endsPhrase(token) || DETERMINER.test(token));
  const words = (to < 0 ? rest : rest.slice(0, to)).reverse();
  return namedIn(words, words.at(-1));
}

/** "In Zone A", "Scenario 2": a named part of the matter. */
const NAMED_PART =
  /\b(phase|block|window|zone|stage|area|unit|plot|scenario|case|option|section|level)s? (?:no\.? ?)?([A-Z]\b|\d+)/gi;
const ORDINAL_PART =
  /\b(first|second|third|fourth|ground|upper|lower) (floor|phase|stage|window|visit|period)\b/gi;
const IN_MONTH = new RegExp(String.raw`\b(?:[Ii]n|[Dd]uring) (${MONTH})\b`, "g");
/** "The delay to the roof", "the damage in the cellar". */
const LOSS_AT =
  /\b(?:delay|damage|loss|cost|overrun|defect)s? (?:to|at|in|on) (?:the )?([a-z][\w-]*)/gi;

/** What a statement is limited to. Empty where it speaks of the whole. */
export function limitsIn(text: string): string {
  const found = [
    ...[...text.matchAll(NAMED_PART)].map(([, kind = "", id = ""]) => `${kind} ${id}`),
    ...[...text.matchAll(ORDINAL_PART)].map(([, nth = "", kind = ""]) => `${nth} ${kind}`),
    ...[...text.matchAll(IN_MONTH)].map(([, month = ""]) => month.slice(0, 3)),
    ...[...text.matchAll(LOSS_AT)].map(([, place = ""]) => `at ${place.replace(/s$/i, "")}`),
  ].map((entry) => entry.toLowerCase());
  return [...new Set(found)].sort().join("|");
}
