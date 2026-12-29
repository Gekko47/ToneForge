/**
 * "the Project Manager" beside "the project manager": one role, so one group (ST-16).
 *
 * Read before single words, so a role is not reported once for each word in it.
 */
import { STOP_WORDS } from "./capitalisationLexicon";
import type { CapitalisationEmit, Range, WordToken } from "./capitalisationText";

export const PHRASE_GROUP_PREFIX = "capitalisation:phrase:";
/** "Date of Survey" beside "Survey Date": the forms are "of" and "pair". */
export const ORDER_GROUP_PREFIX = "capitalisation:order:";

export interface PhraseText {
  readonly nodeIndex: number;
  readonly text: string;
  readonly tokens: readonly WordToken[];
  /** Spans another group has claimed; matched phrases are added. */
  readonly ranges: Range[];
  readonly opensSentence: (start: number) => boolean;
}

const LONGEST = 3;
/** With one of these before it, "Project Manager" is the role and not somebody's title. */
const DETERMINER = /^(?:the|an?|his|her|their|its|this|each|that|.*['’]s|.*s['’])$/iu;
/** An adjective that may stand between: "the revised Handover Date". */
const QUALIFIER = /^(?:planned|actual|original|revised|forecast|agreed|new|first|final|current)$/u;
const TITLE = /^\p{Lu}\p{Ll}+$/u;
const LOWER = /^\p{Ll}+$/u;

interface Phrase extends Range {
  readonly key: string;
  readonly form: "title" | "lower";
  readonly determined: boolean;
}

const spaced = (text: string, left: WordToken | undefined, right: WordToken | undefined) =>
  left !== undefined &&
  right !== undefined &&
  /^[ \u00a0]$/u.test(text.slice(left.end, right.start));

function phraseAt(entry: PhraseText, at: number, length: number, form: RegExp): Phrase | null {
  const { text, tokens } = entry;
  const words = tokens.slice(at, at + length);
  const [first] = words;
  const last = words[words.length - 1];
  if (first === undefined || last === undefined || words.length < length) return null;
  const fits = words.every(
    (word, i) =>
      form.test(word.text) &&
      !STOP_WORDS.has(word.text.toLowerCase()) &&
      (i === 0 || spaced(text, words[i - 1], word)),
  );
  if (!fits || entry.opensSentence(first.start)) return null;
  const qualified =
    spaced(text, tokens[at - 1], first) && QUALIFIER.test(tokens[at - 1]?.text ?? "");
  const before = tokens[at - (qualified ? 2 : 1)];
  return {
    key: words.map((word) => word.text.toLowerCase()).join(" "),
    form: form === TITLE ? "title" : "lower",
    determined:
      spaced(text, before, qualified ? tokens[at - 1] : first) &&
      DETERMINER.test(before?.text ?? ""),
    start: first.start,
    end: last.end,
  };
}

/** Most words open with a plain small letter, so that is settled without a pattern. */
function opensWithCapital(word: WordToken | undefined): boolean {
  if (word === undefined) return false;
  const code = word.text.charCodeAt(0);
  return code <= 127 ? code >= 65 && code <= 90 : /^\p{Lu}/u.test(word.text);
}

/** Whole runs of capitalised words: "Project Manager", but not part of "Acme Project Manager". */
function titled(entry: PhraseText): Phrase[] {
  const { text, tokens } = entry;
  const found: Phrase[] = [];
  let at = 0;
  while (at < tokens.length) {
    let length = 0;
    while (
      opensWithCapital(tokens[at + length]) &&
      (length === 0 || spaced(text, tokens[at + length - 1], tokens[at + length]))
    ) {
      length += 1;
    }
    // "The Project Manager" opens a sentence; the role starts at the second word.
    const lead = length > 2 && STOP_WORDS.has(tokens[at]?.text.toLowerCase() ?? "") ? 1 : 0;
    const size = length - lead;
    const end = tokens[at + length - 1]?.end ?? text.length;
    // "the Building Regulations 2010" and "the Fire Safety (England) Regulations" are titles.
    const goesOn = /^[ \u00a0]*(?:[\d(&/-]|(?:of|and|for)\s+(?:the\s+)?\p{Lu})/u.test(
      text.slice(end),
    );
    const phrase =
      !goesOn && size >= 2 && size <= LONGEST ? phraseAt(entry, at + lead, size, TITLE) : null;
    if (phrase !== null) found.push(phrase);
    at += Math.max(length, 1);
  }
  return found;
}

/** The title goes on: "Date of Survey Report", "Date of Survey and Repair". */
const GOES_ON = /^[ \u00a0]*(?:[\d(&/-]|\p{Lu}|(?:of|and|for)\s+(?:the\s+)?\p{Lu})/u;

/** Only a date or a document is one thing by either order; a "Manager of Works" is a post. */
const TURNABLE = /^(?:Date|Certificate|Notice|Statement|Schedule|Report|Letter)$/u;

/** "Date of Survey" at `at`, standing alone, with each noun capitalised. */
function ofFormAt(entry: PhraseText, at: number): Phrase | null {
  const { text, tokens } = entry;
  const [noun, of, other, last] = tokens.slice(at, at + 4);
  if (noun === undefined || of?.text !== "of" || other === undefined) return null;
  if (!spaced(text, noun, of) || !spaced(text, of, other)) return null;
  if (!TURNABLE.test(noun.text) || !TITLE.test(other.text) || entry.opensSentence(noun.start)) {
    return null;
  }
  // "Date of Practical Completion": a term of two words.
  const second = last !== undefined && spaced(text, other, last) && TITLE.test(last.text);
  const term = second ? [other, last] : [other];
  const end = (second ? last : other).end;
  const before = tokens[at - 1];
  const inName =
    spaced(text, before, noun) &&
    opensWithCapital(before) &&
    !STOP_WORDS.has(before?.text.toLowerCase() ?? "");
  if (inName || GOES_ON.test(text.slice(end))) return null;
  const key = [...term, noun].map((word) => word.text.toLowerCase()).join(" ");
  return { key, form: "title", determined: false, start: noun.start, end };
}

const free = ({ ranges }: PhraseText, { start, end }: Range): boolean =>
  !ranges.some((range) => start < range.end && range.start < end);

/** Only two-word terms capitalised in both orders; "the date of survey" is a description. */
function emitOrderGroups(
  entries: readonly PhraseText[],
  seen: ReadonlyMap<string, readonly { entry: PhraseText; phrase: Phrase }[]>,
  emit: CapitalisationEmit,
): void {
  const turned = new Map<string, { entry: PhraseText; phrase: Phrase }[]>();
  entries.forEach((entry) =>
    entry.tokens.forEach((_token, at) => {
      const phrase = ofFormAt(entry, at);
      if (phrase === null || !seen.has(phrase.key) || !free(entry, phrase)) return;
      turned.set(phrase.key, [...(turned.get(phrase.key) ?? []), { entry, phrase }]);
    }),
  );
  turned.forEach((ofForms, key) => {
    const titles = (seen.get(key) ?? []).filter(({ phrase }) => phrase.form === "title");
    // The rarer order is the one marked. A commoner one may be counted where the capitals
    // are already asked about, since nothing more is then said of those places.
    const pairs =
      ofForms.length < titles.length
        ? titles
        : titles.filter(({ entry, phrase }) => free(entry, phrase));
    if (pairs.length === 0) return;
    const note = (form: string, list: typeof pairs): void =>
      list.forEach(({ entry, phrase: { start, end } }) => {
        emit(entry.nodeIndex, `${ORDER_GROUP_PREFIX}${key}`, form, start, end);
        entry.ranges.push({ start, end });
      });
    note("pair", pairs);
    note("of", ofForms);
  });
}

export function emitPhraseGroups(entries: readonly PhraseText[], emit: CapitalisationEmit): void {
  const seen = new Map<string, { entry: PhraseText; phrase: Phrase }[]>();
  const note = (entry: PhraseText, phrase: Phrase): void => {
    if (entry.ranges.some((range) => phrase.start < range.end && range.start < phrase.end)) return;
    const list = seen.get(phrase.key) ?? [];
    list.push({ entry, phrase });
    seen.set(phrase.key, list);
  };
  entries.forEach((entry) => titled(entry).forEach((phrase) => note(entry, phrase)));
  if (seen.size === 0) return;

  const firstWords = new Map<string, Set<number>>();
  seen.forEach((_list, key) => {
    const words = key.split(" ");
    const lengths = firstWords.get(words[0] ?? "") ?? new Set<number>();
    firstWords.set(words[0] ?? "", lengths.add(words.length));
  });
  entries.forEach((entry) =>
    entry.tokens.forEach((token, at) =>
      firstWords.get(token.text)?.forEach((length) => {
        const phrase = phraseAt(entry, at, length, LOWER);
        if (phrase !== null && seen.has(phrase.key)) note(entry, phrase);
      }),
    ),
  );

  seen.forEach((list, key) => {
    // "fire safety" describes; "the Project Manager" names. Only names are compared.
    const named = list.filter(({ phrase }) => phrase.determined);
    if (new Set(named.map(({ phrase }) => phrase.form)).size < 2) return;
    named.forEach(({ entry, phrase }) => {
      const { start, end, form } = phrase;
      emit(entry.nodeIndex, `${PHRASE_GROUP_PREFIX}${key}`, form, start, end);
      entry.ranges.push({ start, end });
    });
  });
  // After the case groups, so that one word is asked about once.
  emitOrderGroups(entries, seen, emit);
}
