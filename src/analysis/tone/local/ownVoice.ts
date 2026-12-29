/** Loaded words (TN-11) and legal conclusions (TN-15) in the expert's own voice. */
import type { LocalToneFinding, LocalToneSettings, TonePlace } from "./types";
import { isOwn, placeOf, type VoiceSentence } from "./voice";
import {
  ADVOCACY_PHRASES,
  COMPARED_MANNER,
  CONDUCT_WORDS,
  COURT_ADDRESSED,
  LEAVES_TO_COURT,
  LEGAL_CONCLUSIONS,
  LOADED_WORDS,
  PLAIN_MANNER,
  PLAIN_USES,
} from "./words";

const plain = (word: string): string => word.trim().toLowerCase().replace(/’/g, "'");
const escaped = (word: string): string =>
  word
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/['’]/g, "['’]")
    .replace(/\s+/g, "\\s+");

interface WordList {
  readonly pattern: RegExp;
  /** Every form, to the name its finding is grouped under. */
  readonly names: ReadonlyMap<string, string>;
}

function listOf(settings: LocalToneSettings): WordList | null {
  const allowed = new Set(settings.allow.map(plain));
  const names = new Map<string, string>();
  const add = (forms: readonly string[]): void => {
    const [name = ""] = forms;
    if (forms.some((form) => allowed.has(plain(form)))) return;
    forms.forEach((form) => names.set(plain(form), name));
  };
  [...LOADED_WORDS, ...CONDUCT_WORDS, ...ADVOCACY_PHRASES].forEach(add);
  settings.avoid.forEach((word) => add([word.trim()]));
  if (names.size === 0) return null;
  const longest = [...names.keys()].sort((left, right) => right.length - left.length);
  return {
    pattern: new RegExp(`(?<![\\w-])(?:${longest.map(escaped).join("|")})(?![\\w-])`, "gi"),
    names,
  };
}

function plainUse(name: string, before: string, after: string): boolean {
  if (/^(?:clearly|plainly)$/.test(name)) {
    // "plainly wrong" after "as" argues; "as clearly as" compares.
    const asAs = /\bas\s+$/i.test(before) && /^\s+as\b/i.test(after);
    return asAs || PLAIN_MANNER.test(after) || COMPARED_MANNER.test(before);
  }
  if (/^(?:unacceptable|careless)$/.test(name)) {
    return (
      !/^\s+(?:conduct|behaviour|attitude|disregard)\b/i.test(after) &&
      !/\bdescribed as\s+(?:an?\s+)?$/i.test(before)
    );
  }
  // Projects and bids are rejected too; arguing it of a claim is the advocate's part.
  if (/^(?:should|must) be (?:rejected|dismissed)$/.test(name)) {
    return !/\b(?:claims?|case|arguments?|contentions?|defences?|positions?|allegations?|set-offs?|counterclaims?|applications?|appeals?|theor(?:y|ies)|evidence)\b[^.;]{0,40}$|\b(?:it|this|that|they)\s$/i.test(
      before,
    );
  }
  return PLAIN_USES[name]?.test(after) === true;
}

/** "her talk, The Court’s Shocking Interest in Quays": a capital inside a sentence is a title. */
const isInTitle = (word: string, before: string, after: string): boolean =>
  /^(?!I )\p{Lu}\p{Ll}/u.test(word) && /[\p{L},]\s$/u.test(before) && /^,?\s\p{Lu}/u.test(after);

const times = (count: number): string => (count === 1 ? "once" : `${count} times`);

/** One finding for each word, with every place it is used. */
export function findLoadedWords(
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): LocalToneFinding[] {
  const list = listOf(settings);
  if (list === null) return [];
  const phrases = new Set(ADVOCACY_PHRASES.map(([name = ""]) => name));
  const found = new Map<string, TonePlace[]>();
  sentences.forEach((sentence) => {
    for (const match of sentence.text.matchAll(COURT_ADDRESSED)) {
      if (!isOwn(sentence, match.index)) continue;
      const place = placeOf(sentence, match.index, match.index + match[0].length);
      found.set(place.text.toLowerCase(), [...(found.get(place.text.toLowerCase()) ?? []), place]);
      phrases.add(place.text.toLowerCase());
    }
    for (const match of sentence.text.matchAll(list.pattern)) {
      const form = plain(match[0].replace(/\s+/g, " "));
      const end = match.index + match[0].length;
      if (!isOwn(sentence, match.index)) continue;
      const before = sentence.text.slice(0, match.index);
      const after = sentence.text.slice(end);
      if (plainUse(form, before, after) || isInTitle(match[0], before, after)) continue;
      const name = list.names.get(form) ?? form;
      found.set(name, [...(found.get(name) ?? []), placeOf(sentence, match.index, end)]);
    }
  });
  return [...found].map(([name, places]) => ({
    key: `tone-local-advocacy-${plain(name)}`,
    check: "advocacy",
    priority: "medium",
    confidence: "high",
    headline: `“${name}” is used ${times(places.length)} in your own voice`,
    summary: phrases.has(name)
      ? "This is how an advocate speaks for a party."
      : "This word argues or condemns. State what you found and why.",
    whyItMatters: "An expert’s duty is to help the court, not to argue for a party.",
    places,
  }));
}

/** One question for the whole report, so one press can settle it. */
export function findLegalConclusions(
  sentences: readonly VoiceSentence[],
  settings: LocalToneSettings,
): LocalToneFinding[] {
  if (!settings.askLegalConclusions) return [];
  const places = sentences.flatMap((sentence) => {
    if (LEAVES_TO_COURT.test(sentence.text)) return [];
    const spans = LEGAL_CONCLUSIONS.flatMap((pattern) =>
      [...sentence.text.matchAll(pattern)].flatMap((match) =>
        isOwn(sentence, match.index + match[0].length - 1) && isOwn(sentence, match.index)
          ? [[match.index, match.index + match[0].length] as const]
          : [],
      ),
    ).sort(([left], [right]) => left - right);
    const [first] = spans;
    return first === undefined ? [] : [placeOf(sentence, first[0], first[1])];
  });
  if (places.length === 0) return [];
  return [
    {
      key: "tone-local-legal",
      check: "legal",
      priority: "medium",
      confidence: "moderate",
      headline:
        places.length === 1
          ? "Do your instructions ask for this legal conclusion?"
          : `Do your instructions ask for these ${places.length} legal conclusions?`,
      summary: "Breach, negligence and liability are normally for the court to decide.",
      whyItMatters: "An expert should say when a question falls outside their expertise.",
      places,
      acceptLabel: "Within my instructions",
    },
  ];
}
