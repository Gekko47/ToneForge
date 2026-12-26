/** Compares the sums, figures, dates and quotations in a note with its sentence. */
import { sumsIn } from "./calculation";
import {
  differs,
  inSpan,
  MATCHES,
  sameSubject,
  UNCLEAR,
  type NoteContext,
  type NoteDifference,
  type PartResult,
} from "./context";
import { compareNoteDates, datesIn, figuresIn, sameFigure, type Figure } from "./figures";
import { compareQuotations, holdsWords, quotedIn, stretchesOf } from "./quoted";

const PREFIX: Readonly<Record<string, string>> = { GBP: "£", USD: "$", EUR: "€" };

/** The worked answer, written the way the note writes its own. */
function written(value: number, like: Figure): string {
  const symbol = PREFIX[like.unit];
  const places = Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2;
  const number = value.toLocaleString("en-GB", {
    // Pence take two places: £8.50, but 8.5%.
    minimumFractionDigits: symbol === undefined ? 0 : places,
    maximumFractionDigits: places,
  });
  if (symbol !== undefined) return `${symbol}${number}`;
  if (like.unit === "") return number;
  if (like.unit === "%") return `${number}%`;
  if (/^[\p{Lu}]{3}$/u.test(like.unit)) return `${like.unit} ${number}`;
  return `${number} ${like.unit}${like.unit.length > 2 ? "s" : ""}`;
}

/** Working with no answer beside it is set against the figure in the text. */
function checkUnanswered({ note, name, text, stretch }: NoteContext): PartResult {
  const own = inSpan(text, stretch, figuresIn).filter(({ unit }) => unit !== "");
  const working = note.text.replace(/[.\s]+$/u, "");
  const answers = own.flatMap((stated) => {
    const sum = sumsIn(`${working} = ${stated.raw}`).pop();
    return sum?.worked == null ? [] : [{ stated, sum, worked: sum.worked }];
  });
  const agrees = answers.some(
    ({ stated, sum, worked }) => Math.abs(worked - stated.value) <= sum.tolerance,
  );
  if (agrees) return MATCHES;
  const [only] = answers;
  // A sum of days cannot be set against an amount of money.
  const sameKind = figuresIn(note.text).some(({ unit }) => unit === only?.stated.unit);
  if (only === undefined || own.length > 1 || !sameKind) return UNCLEAR;
  return differs({
    message: `${name} comes to ${written(only.worked, only.stated)}; the text gives ${only.stated.raw}.`,
    inText: only.stated,
  });
}

export function checkCalculation(context: NoteContext): PartResult {
  const { note, name, text } = context;
  const sums = sumsIn(note.text);
  const last = sums[sums.length - 1];
  if (last === undefined) return checkUnanswered(context);
  const wrong = sums.flatMap(({ worked, tolerance, result }): NoteDifference[] =>
    worked === null || Math.abs(worked - result.value) <= tolerance
      ? []
      : [
          {
            message: `${name} shows ${result.raw}, but its sum comes to ${written(worked, result)}.`,
            inNote: result,
            inText: inSpan(text, context.stretch, figuresIn).find((f) => sameFigure(f, result)),
          },
        ],
  );
  if (wrong.length > 0) return differs(...wrong);
  const inSentence = inSpan(text, context.sentence, figuresIn);
  if (sums.some(({ result }) => inSentence.some((figure) => sameFigure(figure, result)))) {
    return sums.some(({ worked }) => worked === null) ? UNCLEAR : MATCHES;
  }
  const inNote = figuresIn(note.text);
  const own = inSpan(text, context.stretch, figuresIn).filter(
    ({ unit }) => unit !== "" && unit === last.result.unit,
  );
  const [stated] = own;
  // Another figure beside the working means the sum may be only part of the answer.
  const beside = inNote.some(
    (f) => f.unit === last.result.unit && !sums.some((s) => f.start >= s.start && f.end <= s.end),
  );
  // One figure of the same kind, and nowhere in the working: it is the one being explained.
  if (
    stated === undefined ||
    beside ||
    own.length > 1 ||
    inNote.some((f) => sameFigure(f, stated))
  ) {
    return UNCLEAR;
  }
  return differs({
    message: `${name} works out ${last.result.raw}; the text gives ${stated.raw}.`,
    inNote: last.result,
    inText: stated,
  });
}

/** Words that say the note's figure is meant to be another one. */
const ANOTHER =
  /\b(?:addition|allow|average|additional|another|balance|before|after|compared|exclud|first|further|initial|instead|maximum|minimum|less|net of|of which|original|other|permit|plan|previous|remain|revised|separate|specif|target|tender|up to|plus|vat|whereas)/iu;

/** Figures and dates only. Whether the meaning agrees needs a reader, or the AI (C4). */
export function checkExplanation(context: NoteContext): PartResult {
  const { note, name, text, stretch, sentence } = context;
  const own = text.slice(stretch.start, stretch.end);
  const comparable = !ANOTHER.test(note.text) && sameSubject(note.text, own);
  const differences: NoteDifference[] = [];
  let same = false;

  const noteFigures = figuresIn(note.text).filter(({ unit }) => unit !== "");
  const textFigures = inSpan(text, sentence, figuresIn);
  const ownFigures = inSpan(text, stretch, figuresIn);
  noteFigures.forEach((figure) => {
    if (textFigures.some((other) => sameFigure(figure, other))) {
      same = true;
      return;
    }
    const alike = ownFigures.filter(({ unit }) => unit === figure.unit);
    const [stated] = alike;
    const alone = noteFigures.filter(({ unit }) => unit === figure.unit).length === 1;
    if (!comparable || stated === undefined || alike.length > 1 || !alone) return;
    differences.push({
      message: `${name} gives ${figure.raw}; the text gives ${stated.raw}.`,
      inNote: figure,
      inText: stated,
    });
  });

  const noteDates = datesIn(note.text);
  const textDates = inSpan(text, sentence, datesIn);
  noteDates.forEach((date) => {
    const results = textDates.map((other) => compareNoteDates(date, other));
    if (results.includes("same")) {
      same = true;
      return;
    }
    const [stated] = textDates;
    if (!comparable || stated === undefined || textDates.length > 1 || noteDates.length > 1) return;
    if (results[0] !== "differs") return;
    differences.push({
      message: `${name} gives ${date.raw}; the text gives ${stated.raw}.`,
      inNote: date,
      inText: stated,
    });
  });
  if (differences.length > 0) return differs(...differences);
  return same ? MATCHES : UNCLEAR;
}

export function checkQuotation(context: NoteContext, body: () => readonly string[]): PartResult {
  const { note, name, text } = context;
  const inText = quotedIn(text);
  const results = quotedIn(note.text).map((quote): PartResult => {
    const compared = inText.map((other) => ({
      other,
      result: compareQuotations(quote.text, other.text),
    }));
    if (compared.some(({ result }) => result === "same")) return MATCHES;
    const near = compared.find(({ result }) => result === "differs");
    if (near !== undefined) {
      return differs({
        message: `${name} quotes this passage in different words from the text.`,
        inNote: quote,
        inText: near.other,
      });
    }
    const stretches = stretchesOf(quote.text);
    return body().some((words) => holdsWords(words, stretches)) ? MATCHES : UNCLEAR;
  });
  return combine(results);
}

/** One difference decides a note; one part that could not be read keeps it from matching. */
export function combine(results: readonly PartResult[]): PartResult {
  const differences = results.flatMap((result) => result.differences);
  if (differences.length > 0) return differs(...differences);
  const all = results.length > 0 && results.every(({ outcome }) => outcome === "matches");
  return all ? MATCHES : UNCLEAR;
}
