/**
 * Small counts a house writes in words: "There were 3 inspections" (spec §4.2).
 *
 * A figure is a count only when a plain word follows that it could be counting. The
 * figure in "4 March", "08:00", "Clause 3", "EOT 2" or "3 mm" names or measures
 * something, and spelling it out would be wrong however low the number.
 */
import type { Finding } from "../core/domain/Finding";
import { monthNumber } from "../shared/utils/text";
import { makeFinding } from "./languageFinding";
import { isSentenceInitial } from "./variants/capitalisationText";
import { countWord } from "./variants/countForms";

/** Words whose number is a name: "revision 0", "item 4". */
const LABEL =
  /^(?:activit(?:y|ies)|annex(?:es)?|appendi(?:x|ces)|articles?|blocks?|chapters?|class(?:es)?|clauses?|columns?|days?|drawings?|editions?|events?|exhibits?|figures?|figs?|floors?|footnotes?|gates?|grades?|grids?|issues?|items?|levels?|lines?|lots?|milestones?|notes?|numbers?|nos?|options?|pages?|pp?|paragraphs?|paras?|parts?|phases?|plots?|points?|questions?|revisions?|revs?|rows?|scenarios?|schedules?|sections?|sheets?|stages?|steps?|tables?|tiers?|types?|units?|versions?|volumes?|weeks?|windows?|zones?)$/iu;
/** What a figure measures, or carries on to, and does not count. */
const NOT_COUNTED =
  /^(?:am|pm|to|and|or|per|by|x|v|vs|is|was|are|were|in|on|at|for|from|as|km|cm|mm|m|kg|mg|g|t|l|ml|kn|mpa|kpa|kw|kwh|mw|kv|hz|ft|lb|million|billion|thousand|hundred|bn|percent|cent)$/iu;
const FIGURE = /(?<![\p{L}\p{N}.,:/£$€¥()[\]#+=×÷*–—-])(\d{1,3})[ \u00a0]+(\p{Ll}[\p{Ll}’']*)/gu;

function namesSomething(before: string): boolean {
  // "5 to 7 days" is one range, written one way.
  if (/\d[ \u00a0]+(?:to|or)[ \u00a0]+$/iu.test(before)) return true;
  // "Clauses 3, 4 and 5 apply": the label before the list names every one of them.
  const head = before.replace(
    /(?:[ \u00a0]*(?:,|and|or|to|&|[–-])?[ \u00a0]*\d+(?:\.\d+)*)+(?:[ \u00a0]*(?:,|and|or|to|&)[ \u00a0]*)+$/iu,
    "",
  );
  const word = /([\p{L}\p{N}]+)\.?[ \u00a0]*$/u.exec(head)?.[1] ?? "";
  if (word === "") return false;
  if (LABEL.test(word) || monthNumber(word) !== null) return true;
  // "EOT 2" and "Event 3" are names; "The 3 inspections" only opens a sentence.
  const opens = isSentenceInitial(head, head.lastIndexOf(word));
  return /^\p{Lu}[\p{Lu}\p{N}]+$/u.test(word) || (/^\p{Lu}/u.test(word) && !opens);
}

export function findFiguresToSpell(text: string, threshold: number | null): Finding[] {
  if (threshold === null) return [];
  return [...text.matchAll(FIGURE)].flatMap((match) => {
    const [, figure = "", next = ""] = match;
    const start = match.index;
    if (Number(figure) > threshold || /^0\d/u.test(figure)) return [];
    if (NOT_COUNTED.test(next) || monthNumber(next) !== null) return [];
    if (namesSomething(text.slice(0, start))) return [];
    const word = countWord(Number(figure));
    return [
      makeFinding({
        category: "language.number.spelling",
        ruleId: "language/numbers",
        profilePath: "language.numbers.numberWordThreshold",
        range: { start, end: start + figure.length, unit: "character" },
        message: `Numbers at or below ${threshold} are spelled out in this style`,
        severity: "warning",
        actual: figure,
        expected: word ?? "",
        // The same count written another way, exactly as the count rule offers it.
        ...(word === undefined
          ? { correctionAvailable: false, correctionReason: "Write this number out in Word." }
          : { correctionAvailable: true, safeBatchKey: `spellOut:${figure}` }),
      }),
    ];
  });
}
