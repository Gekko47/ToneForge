/** The amounts and dates of a paragraph, and how two of them may differ. */
import { compareNoteDates, datesIn, figuresIn, sameFigure } from "../integrity/notes/figures";
import type { Figure, NoteDate } from "../integrity/notes/figures";
import type { ReadableText } from "../reportPlace";

export interface Value {
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  /** A currency, "%", "day" and so on, or "date". */
  readonly kind: string;
  readonly figure?: Figure;
  readonly date?: NoteDate;
  /** The word between a number and its unit: "lost" in "30 lost hours". */
  readonly adjective?: string;
}

/** "340 extra hours": one known word between the number and its unit. */
const QUALIFIED =
  /^[ \u00a0]+(additional|extra|further|lost|overtime|total)[ \u00a0]+(hour|day|week)s?\b/iu;

/** Only here: `figuresIn` serves many checks, so it does not read past the word. */
function measured(text: string, figure: Figure): Value[] {
  if (figure.unit !== "") return [{ ...figure, kind: figure.unit, figure }];
  const [words, adjective = "", unit = ""] = QUALIFIED.exec(text.slice(figure.end)) ?? [];
  if (words === undefined) return [];
  const end = figure.end + words.length;
  const read = { ...figure, unit: unit.toLowerCase(), raw: text.slice(figure.start, end), end };
  return [{ ...read, kind: read.unit, figure: read, adjective: adjective.toLowerCase() }];
}

export function valuesIn(entry: ReadableText): Value[] {
  const { text } = entry;
  const figures = figuresIn(text).flatMap((figure) => measured(text, figure));
  const dates = datesIn(text).map((date): Value => ({ ...date, kind: "date", date }));
  return [...figures, ...dates]
    .filter(({ start, end }) => !entry.quoted(start, end))
    .sort((left, right) => left.start - right.start);
}

export const basisOf = ({ raw }: Value): string =>
  /calendar/iu.test(raw) ? "calendar" : /working|business/iu.test(raw) ? "working" : "";

export const twoBases = (one: Value, two: Value): boolean =>
  one.kind === "day" && two.kind === "day" && new Set([basisOf(one), basisOf(two), ""]).size === 3;

/** "12 days" restated as "12 working days": the same period with its basis left out. */
export const basisDropped = (one: Value, two: Value): boolean =>
  one.kind === "day" &&
  two.kind === "day" &&
  one.figure?.value === two.figure?.value &&
  [basisOf(one), basisOf(two)].sort().join() === ",working";

export function basisMessage(one: Value, two: Value): string {
  const [named, bare] = basisOf(one) === "" ? [two, one] : [one, two];
  return basisOf(bare) === ""
    ? `This period is given as ${named.raw} and as ${bare.raw}. Which kind of day is meant?`
    : `This period is given in calendar days and in working days (${one.raw} and ${two.raw}). Is the basis explained?`;
}

export function differ(one: Value, two: Value): boolean {
  // "Overtime hours" and "lost hours" are two things.
  if ((one.adjective ?? two.adjective) !== (two.adjective ?? one.adjective)) return false;
  if (one.figure !== undefined && two.figure !== undefined) {
    return !sameFigure(one.figure, two.figure);
  }
  if (one.date === undefined || two.date === undefined) return false;
  return compareNoteDates(one.date, two.date) === "differs";
}

export const OTHER_CASE =
  /\b(?:if|scenario|alternative\w*|option|revised|earlier|previous\w*|original\w*)\b/iu;
export const CONVERTS =
  /\b(?:equal\w*|equivalent|equates?|convert\w*|conversion|which is|that is|works? out|corresponds?|represents?|weekends?|holidays?)\b|\bi\.e\./iu;
