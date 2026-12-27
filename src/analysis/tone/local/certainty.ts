/** One scale of certainty within a section (TN-16). SB-17 compares across sections. */
import { stems } from "./opinions";
import type { LocalToneFinding } from "./types";
import { ownText, placeOf, wholePlace, type VoiceSentence } from "./voice";

const LEVELS: readonly { readonly name: string; readonly words: RegExp }[] = [
  {
    name: "possible",
    words:
      /\b(?:possibl[ey]|possibility|might|may(?!\s+\d)|could have|conceivabl[ey]|cannot be (?:ruled out|excluded))\b/i,
  },
  {
    name: "likely",
    words:
      /\b(?:(?<!un)likely|probabl[ey]|on (?:the|a) balance of probabilities|in all likelihood)\b/i,
  },
  {
    name: "certain",
    words:
      /\b(?:certain(?:ly)?(?! (?:of the|parts?|areas?|items?|documents?|drawings?|works?))|definitely|must have|no (?:real )?doubt|undoubtedly|I am (?:sure|satisfied|certain)|established that)\b/i,
  },
];
const NEGATIVE = /\b(?:not|never|no|unlikely|neither|nor)\b/i;
const CONTRAST = /\b(?:but|rather than|although|though|not|than|if|whereas|or)\b/i;

interface Graded {
  readonly sentence: VoiceSentence;
  readonly level: number;
  readonly at: readonly [number, number];
  readonly words: ReadonlySet<string>;
  readonly negative: boolean;
}

function grade(sentence: VoiceSentence): Graded | null {
  const own = ownText(sentence);
  if (/\bif\b/i.test(own)) return null;
  const found = LEVELS.flatMap(({ words }, level) => {
    const match = words.exec(own);
    return match === null
      ? []
      : [{ level, at: [match.index, match.index + match[0].length] as const }];
  });
  const [only] = found;
  if (only === undefined || found.length > 1) return null;
  const rest = own.slice(0, only.at[0]) + own.slice(only.at[1]);
  const words = stems(rest);
  return { sentence, ...only, words, negative: NEGATIVE.test(rest) };
}

/** The same point: most of the shorter sentence's words are in the other. */
function samePoint(left: Graded, right: Graded): boolean {
  if (left.negative !== right.negative) return false;
  const shared = [...left.words].filter((word) => right.words.has(word)).length;
  return shared >= 3 && shared / Math.min(left.words.size, right.words.size) >= 0.6;
}

/** What a court or tribunal decided is not the author's own certainty. */
const DECIDED =
  /\b(?:court|tribunal|judge|arbitrators?|adjudicator|panel|board)s?\b[^.]{0,40}\b(?:found|held|reasoned|ruled|decided|determined|ordered)\b/i;
/** Sentences that share less than this much of the shorter one are on different points. */
const SHARED_SUBJECT = 0.3;

/** Doubt in words the scale above does not hold. */
const DOUBT =
  /\b(?:appears?|seems?|suggests?|some (?:indication|evidence|sign)|one (?:explanation|possibility)|cannot (?:be )?(?:exclude[d]?|rule[d]? out)|not (?:certain|clear|sure))\b/i;

/**
 * Two sentences of one section that share a subject, where only one shows doubt or each
 * shows a different degree of it. Whether they make the same point needs a reader.
 */
export function possibleSwaps(
  sentences: readonly VoiceSentence[],
): (readonly [VoiceSentence, VoiceSentence])[] {
  const usable = sentences.flatMap((sentence) => {
    const own = sentence.text;
    if (
      sentence.reported.length > 0 ||
      own.includes("\u00a4") ||
      /\bif\b|\?/i.test(own) ||
      DECIDED.test(own)
    )
      return [];
    const found = LEVELS.findIndex(({ words }) => words.test(own));
    const level = found >= 0 ? found : DOUBT.test(own) ? 0 : 2;
    return [{ sentence, level, words: stems(own), graded: grade(sentence) }];
  });
  const pairs = usable.flatMap((left, index) =>
    usable.slice(index + 1).flatMap((right) => {
      if (left.sentence.sectionId !== right.sentence.sectionId || left.level === right.level)
        return [];
      const shared = [...left.words].filter((word) => right.words.has(word)).length;
      const least = SHARED_SUBJECT * Math.min(left.words.size, right.words.size);
      if (shared < Math.max(2, least)) return [];
      const known =
        left.graded !== null && right.graded !== null && samePoint(left.graded, right.graded);
      return known ? [] : [{ pair: [left.sentence, right.sentence] as const, shared }];
    }),
  );
  // The likeliest first, for when a limit leaves some out.
  return pairs.sort((a, b) => b.shared - a.shared).map(({ pair }) => pair);
}

const quoted = ({ sentence, at }: Graded): string => sentence.raw.slice(at[0], at[1]).toLowerCase();

export function findCertaintySwaps(sentences: readonly VoiceSentence[]): LocalToneFinding[] {
  const findings: LocalToneFinding[] = [];
  const graded = sentences.flatMap((sentence) => grade(sentence) ?? []);
  const used = new Set<Graded>();
  graded.forEach((left, index) => {
    if (used.has(left)) return;
    const right = graded
      .slice(index + 1)
      .find(
        (entry) =>
          entry.sentence.sectionId === left.sentence.sectionId &&
          entry.level !== left.level &&
          !used.has(entry) &&
          samePoint(left, entry),
      );
    if (right === undefined) return;
    used.add(right);
    findings.push({
      key: `tone-local-certainty-${left.sentence.sectionId}-${findings.length}`,
      check: "certainty",
      priority: "medium",
      confidence: "moderate",
      headline: `One point is “${quoted(left)}”, then “${quoted(right)}”`,
      summary: "Both sentences seem to make the same point, with a different degree of certainty.",
      whyItMatters: "The reader must know how sure you are.",
      places: [wholePlace(left.sentence), wholePlace(right.sentence)],
    });
  });
  sentences.forEach((sentence) => {
    const own = ownText(sentence);
    const weak = /\b(?:possible|possibly|might|may have|could have)\b/i.exec(own);
    const strong =
      /\b(?:on (?:the|a) balance of probabilities|more likely than not|certainly|definitely|no doubt)\b/i.exec(
        own,
      );
    if (weak === null || strong === null) return;
    const from = Math.min(weak.index, strong.index);
    const to = Math.max(weak.index + weak[0].length, strong.index + strong[0].length);
    if (CONTRAST.test(own.slice(from, to).replace(strong[0], ""))) return;
    findings.push({
      key: `tone-local-certainty-both-${sentence.nodeId}-${stems(own).size}`,
      check: "certainty",
      priority: "medium",
      confidence: "high",
      headline: `“${weak[0]}” and “${strong[0]}” in one opinion`,
      summary: "These are two different degrees of certainty.",
      whyItMatters: "The reader must know how sure you are.",
      places: [placeOf(sentence, from, to)],
    });
  });
  return findings;
}
