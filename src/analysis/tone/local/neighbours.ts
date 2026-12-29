/**
 * A sudden change between neighbouring paragraphs (TN-4).
 *
 * Whole-document measuring merges short paragraphs, so a chatty paragraph of twenty
 * words disappears into its neighbours. Here each paragraph is compared with the one
 * before it, on the few qualities that a handful of words can show.
 */
import { hashText } from "../../../shared/utils/text";
import { scanSentences } from "../../structure/sentences";
import { HEDGE_EXCLUDED, HEDGE_MODALS } from "../measure/bands";
import { scanMarkers, type MarkerHit } from "../measure/markers";
import { tokenise } from "../measure/tokenise";
import type { LocalToneFinding, TonePlace } from "./types";
import { isOwn, ownText, placeOf, wholePlace, type VoiceSentence } from "./voice";
import { LOADED_WORDS, STRONG_IDIOMS } from "./words";

/** UNCALIBRATED: fewer words than this cannot show a tone. */
export const MIN_PARAGRAPH_WORDS = 15;
/** UNCALIBRATED: marks in one paragraph, with none next to it, that make a jump. */
export const MIN_MARKS = 2;
/** More places than this read as a habit, so they are listed once. */
const SEPARATE = 3;
const SHOWN_MARKS = 3;

/** "Never" and "proved" are as often facts as emphasis. */
const FACTUAL_BOOSTERS = new Set(["never", "always", "prove", "proves", "proven", "proved"]);
/** Plain words of careful prose; two of them are not heat, nor speech. */
const MILD = new Set(
  "very particularly highly actually things thing really quite especially extremely significantly substantially considerably strongly entirely completely fully".split(
    " ",
  ),
);
const LOADED = new Set(LOADED_WORDS.flat().map((word) => word.toLowerCase()));

const QUALITIES = ["informal", "firm", "hedged", "heated", "we", "author"] as const;
export type Quality = (typeof QUALITIES)[number];
type Mark = TonePlace;

export interface Paragraph {
  readonly sentences: readonly VoiceSentence[];
  readonly sectionId: string;
  readonly words: number;
  /** A strong idiom, which is informal on its own. */
  readonly idiom: boolean;
  readonly marks: Readonly<Record<Quality | "I", readonly Mark[]>>;
}

function qualityOf(hit: MarkerHit): Quality | "I" | null {
  if (LOADED.has(hit.word)) return hit.classId === "boosters" ? "firm" : "heated";
  if (MILD.has(hit.word)) return null;
  switch (hit.classId) {
    case "contractions":
    case "colloquialisms":
    case "secondPerson":
      return "informal";
    case "boosters":
      return FACTUAL_BOOSTERS.has(hit.word) ? null : "firm";
    case "hedges":
      return HEDGE_EXCLUDED.has(hit.word) ? null : "hedged";
    case "modalWeak":
      return HEDGE_MODALS.has(hit.word) ? "hedged" : null;
    case "probabilityPhrases":
      return "hedged";
    case "intensifiers":
      return "heated";
    case "firstPersonSingular":
      return "I";
    case "firstPersonPlural":
      return "we";
    default:
      return null;
  }
}

/** Only as the subject of a verb: "for the author to consider" names no voice. */
const AUTHOR =
  /(?<!\b(?:for|to|by|of|with|from|at|on|about)\s)\b(?:the (?:present )?(?:author|writer|undersigned)|this expert)\b(?=\s+(?:(?:also|then|now|\w+ly)\s+)*(?:has|have|had|is|was|will|would|can|could|may|might|does|did|must|should|cannot|found|saw|took|made|met|wrote|(?!(?:this|its|his|as|thus)\b)\w+(?:s|ed))\b)/gi;

function paragraphOf(sentences: readonly VoiceSentence[]): Paragraph {
  const marks: Record<Quality | "I", Mark[]> = {
    informal: [],
    firm: [],
    hedged: [],
    heated: [],
    we: [],
    author: [],
    I: [],
  };
  let words = 0;
  let idiom = false;
  sentences.forEach((sentence) => {
    const own = ownText(sentence);
    const tokens = tokenise(own, scanSentences(own), []);
    words += tokens.length;
    scanMarkers(tokens).hits.forEach((hit) => {
      const quality = qualityOf(hit);
      if (quality !== null) marks[quality].push(placeOf(sentence, hit.start, hit.end));
    });
    tokens.forEach(({ lower, start, end }) => {
      if (
        LOADED.has(lower) &&
        !marks.heated.concat(marks.firm).some((mark) => mark.start === sentence.start + start)
      ) {
        marks.heated.push(placeOf(sentence, start, end));
      }
    });
    for (const match of sentence.text.matchAll(AUTHOR)) {
      if (!isOwn(sentence, match.index)) continue;
      marks.author.push(placeOf(sentence, match.index, match.index + match[0].length));
    }
    for (const match of sentence.text.matchAll(STRONG_IDIOMS)) {
      if (!isOwn(sentence, match.index)) continue;
      idiom = true;
      marks.informal.push(placeOf(sentence, match.index, match.index + match[0].length));
    }
    if (/!\s*$/.test(own)) marks.informal.push(wholePlace(sentence));
  });
  return { sentences, sectionId: sentences[0]?.sectionId ?? "", words, idiom, marks };
}

const TEXT: Readonly<Record<Quality, { headline: string; summary: string; why: string }>> = {
  informal: {
    headline: "This paragraph turns informal",
    summary: "The paragraph beside it is formal. These words belong to speech.",
    why: "A sudden change of manner makes a report look unfinished.",
  },
  firm: {
    headline: "This paragraph is suddenly certain",
    summary: "The paragraph beside it is cautious. Nothing here says what made you sure.",
    why: "The reader must know how sure you are, and why.",
  },
  hedged: {
    headline: "This paragraph is suddenly cautious",
    summary: "The paragraph beside it is certain. Say what is in doubt, or keep the same strength.",
    why: "The reader must know how sure you are, and why.",
  },
  heated: {
    headline: "This paragraph is suddenly heated",
    summary: "The paragraph beside it is measured. Strong words need a reason.",
    why: "An expert who sounds angry sounds partial.",
  },
  we: {
    headline: "“I” becomes “we”",
    summary: "The paragraph beside it is written as “I”. Say who else is meant, or keep to “I”.",
    why: "The opinion must be plainly yours.",
  },
  author: {
    headline: "“I” becomes “the author”",
    summary: "The paragraph beside it is written as “I”. One form is easier to follow.",
    why: "The opinion must be plainly yours.",
  },
};

/** "You" alone may quote a rule or address the reader of a guide. */
const isPlainYou = ({ text }: Mark): boolean => /^you(?:r|rs|rself)?$/i.test(text);

const has = (paragraph: Paragraph, quality: Quality): boolean =>
  (quality === "informal" && paragraph.idiom) ||
  (paragraph.marks[quality].length >= (quality === "author" ? 1 : MIN_MARKS) &&
    !(quality === "informal" && paragraph.marks.informal.every(isPlainYou)));

/** Whether `one` has the quality and `other`, beside it, plainly has not. */
function jumps(one: Paragraph, other: Paragraph, quality: Quality): boolean {
  if (!has(one, quality)) return false;
  switch (quality) {
    case "firm":
      return one.marks.hedged.length === 0 && has(other, "hedged") && other.marks.firm.length === 0;
    case "hedged":
      return one.marks.firm.length === 0 && has(other, "firm") && other.marks.hedged.length === 0;
    case "we":
    case "author":
      return (
        one.marks.I.length === 0 && other.marks.I.length > 0 && other.marks[quality].length === 0
      );
    default:
      return other.marks[quality].length === 0;
  }
}

interface Jump {
  readonly quality: Quality;
  readonly at: Paragraph;
  readonly beside: Paragraph;
}

const OPPOSED: ReadonlySet<Quality> = new Set(["firm", "hedged"]);
/** Back to how the text read before the odd paragraph, so not a second change. */
const returnsTo = (quality: Quality, earlier: Paragraph | undefined): boolean =>
  earlier !== undefined && has(earlier, quality);

function jumpsIn(paragraphs: readonly Paragraph[]): Jump[] {
  return paragraphs.flatMap((at, index) => {
    if (at.words < MIN_PARAGRAPH_WORDS) return [];
    const near = (step: number): Paragraph | undefined => {
      const beside = paragraphs[index + step];
      return beside?.sectionId === at.sectionId ? beside : undefined;
    };
    const before = near(-1);
    const after = near(1);
    // The paragraph before decides; the first of a section is held against the next.
    const beside = before ?? after;
    if (beside === undefined) return [];
    return QUALITIES.filter(
      (quality) =>
        jumps(at, beside, quality) &&
        (!OPPOSED.has(quality) || (before !== undefined && !returnsTo(quality, near(-2)))),
    ).map((quality) => ({ quality, at, beside }));
  });
}

/** The words that show a quality, and one sentence from the text they are held against. */
export function shownPlaces(
  at: readonly Paragraph[],
  beside: readonly Paragraph[],
  quality: Quality,
): TonePlace[] {
  const example = beside[0]?.sentences[0];
  return [
    ...at.flatMap(({ marks }) => marks[quality]).slice(0, SHOWN_MARKS),
    ...(example === undefined ? [] : [wholePlace(example, true)]),
  ];
}

export function paragraphsOf(sentences: readonly VoiceSentence[]): Paragraph[] {
  const groups = new Map<number, VoiceSentence[]>();
  sentences.forEach((sentence) => {
    const group = groups.get(sentence.paragraph);
    if (group === undefined) groups.set(sentence.paragraph, [sentence]);
    else group.push(sentence);
  });
  return [...groups.values()].map(paragraphOf);
}

export function findParagraphJumps(
  paragraphs: readonly Paragraph[],
  /** Reported once already, as a change through the whole report. */
  drifting: ReadonlySet<Quality> = new Set(),
): LocalToneFinding[] {
  const found = jumpsIn(paragraphs).filter(({ quality }) => !drifting.has(quality));
  return QUALITIES.flatMap((quality) => {
    const mine = found.filter((jump) => jump.quality === quality);
    const { headline, summary, why } = TEXT[quality];
    const parts = mine.length > SEPARATE ? [mine] : mine.map((jump) => [jump]);
    return parts.map((part): LocalToneFinding => {
      const [first] = part;
      const words = first?.at.sentences.map(({ raw }) => raw).join(" ") ?? "";
      return {
        key: `tone-local-jump-${quality}-${part.length > 1 ? "all" : hashText(words)}`,
        check: "neighbour",
        priority: "medium",
        confidence: "moderate",
        headline: part.length > 1 ? `${headline}: ${part.length} places` : headline,
        summary,
        whyItMatters: why,
        places:
          part.length > 1
            ? part.flatMap((jump) => jump.at.marks[quality].slice(0, 1))
            : part.flatMap(({ at, beside }) => shownPlaces([at], [beside], quality)),
      };
    });
  });
}
