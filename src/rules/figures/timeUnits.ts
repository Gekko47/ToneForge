/** "2,600 hours" in one place and "2,600 days" for the same thing in another (SB-13). */
import { figuresIn, type Figure } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import type { ClaimDifference } from "./claim";

/**
 * Few periods last a thousand days, so below this a match of hours with days is more
 * likely chance than a slip. Uncalibrated.
 */
const LEAST = 1000;

/** Words after a determiner: close enough to a sentence's nouns. */
const NAMED = /\b(?:the|an?|this|that|its|our|each|of)\s+(\p{L}{3,})(?:\s+(\p{L}{3,}))?/giu;
const NOT_A_NAME = new Set(
  "hour hours day days week weeks time period total same whole report sum number was were for and had has ran the".split(
    " ",
  ),
);
const namesIn = (sentence: string): Set<string> =>
  new Set(
    [...sentence.matchAll(NAMED)]
      .flatMap(([, one = "", two = ""]) => [one.toLowerCase(), two.toLowerCase()])
      .filter((word) => word !== "" && !NOT_A_NAME.has(word)),
  );

interface Timed {
  readonly entry: ReadableText;
  readonly figure: Figure;
  readonly sentence: string;
}

export function twoTimeUnits(entries: readonly ReadableText[]): ClaimDifference[] {
  const seen: Timed[] = [];
  const reported = new Set<number>();
  return entries.flatMap((entry): ClaimDifference[] => {
    if (!/\d,?\d{3}/u.test(entry.text)) return [];
    const figures = figuresIn(entry.text).filter(
      ({ unit, value, start, end }) =>
        /^(?:hour|day|week)$/u.test(unit) && value >= LEAST && !entry.quoted(start, end),
    );
    return sentencesOf(entry.text).flatMap((span) => {
      const sentence = entry.text.slice(span.start, span.end);
      return figures
        .filter((f) => f.start >= span.start && f.end <= span.end)
        .flatMap((figure): ClaimDifference[] => {
          const now = { entry, figure, sentence };
          const other = seen.find(
            (each) =>
              each.figure.value === figure.value &&
              (each.figure.unit === "hour") !== (figure.unit === "hour") &&
              ((each.entry === entry && each.sentence === sentence) ||
                [...namesIn(each.sentence)].some((name) => namesIn(sentence).has(name))),
          );
          seen.push(now);
          // "2,000 hours over 2,000 days" is an hour a day.
          const spread = /\b(?:over|across|during|within)\s+$/iu.test(
            entry.text.slice(0, figure.start),
          );
          if (other === undefined || spread || reported.has(figure.value)) return [];
          reported.add(figure.value);
          const message = `${figure.value} is given in ${figure.unit}s here (${figure.raw}) and in ${other.figure.unit}s in “${other.sentence.trim().slice(0, 80)}”.`;
          const at = { start: figure.start, end: figure.end };
          return [{ kind: "claim", question: "twice", entry, ...at, message }];
        });
    });
  });
}
