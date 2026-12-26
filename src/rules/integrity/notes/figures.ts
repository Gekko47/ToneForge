/** Amounts, quantities and dates as a note or its sentence writes them. */

export interface Figure {
  readonly raw: string;
  readonly value: number;
  /** "GBP", "%", "day", "m2" and so on; empty for a bare number. */
  readonly unit: string;
  /** Half of the last place shown, scaled: the most that rounding can explain. */
  readonly precision: number;
  /** Written as a decimal or in thousands or millions, so it may itself be rounded. */
  readonly rounded: boolean;
  readonly start: number;
  readonly end: number;
}

export interface NoteDate {
  readonly raw: string;
  readonly year: number;
  readonly month: number;
  /** 0 when only the month is given. */
  readonly day: number;
  /** 3/4/2021 can be read two ways. */
  readonly ambiguous: boolean;
  readonly start: number;
  readonly end: number;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY_FIRST = new RegExp(
  `\\b(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?${MONTH},?\\s+(\\d{4})\\b`,
  "giu",
);
const MONTH_FIRST = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,\\s*(\\d{4})\\b`, "giu");
const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/gu;
const SLASHED = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b/gu;

const monthOf = (word: string): number => MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;

export function datesIn(text: string): NoteDate[] {
  const found: NoteDate[] = [];
  const add = (match: RegExpMatchArray, year: number, month: number, day: number, two = false) => {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (month < 1 || month > 12 || day > 31) return;
    if (found.some((other) => start < other.end && other.start < end)) return;
    found.push({ raw: match[0], year, month, day, ambiguous: two, start, end });
  };
  for (const m of text.matchAll(ISO)) add(m, Number(m[1]), Number(m[2]), Number(m[3]));
  for (const m of text.matchAll(MONTH_FIRST)) {
    add(m, Number(m[3]), monthOf(m[1] ?? ""), Number(m[2]));
  }
  for (const m of text.matchAll(DAY_FIRST)) {
    add(m, Number(m[3]), monthOf(m[2] ?? ""), Number(m[1] ?? 0));
  }
  for (const m of text.matchAll(SLASHED)) {
    const [day, month] = [Number(m[1]), Number(m[2])];
    const year = Number(m[3]) + ((m[3] ?? "").length === 2 ? 2000 : 0);
    if (month > 12) add(m, year, day, month);
    else add(m, year, month, day, day <= 12 && day !== month);
  }
  return found.sort((left, right) => left.start - right.start);
}

/** "same", "differs", or null where the two cannot be compared. */
export function compareNoteDates(a: NoteDate, b: NoteDate): "same" | "differs" | null {
  const equal = (x: NoteDate, y: NoteDate): boolean =>
    x.year === y.year && x.month === y.month && (x.day === 0 || y.day === 0 || x.day === y.day);
  if (equal(a, b)) return a.day === 0 || b.day === 0 ? null : "same";
  const swapped = (date: NoteDate): NoteDate => ({ ...date, month: date.day, day: date.month });
  if ((a.ambiguous && equal(swapped(a), b)) || (b.ambiguous && equal(a, swapped(b)))) return null;
  return "differs";
}

const CURRENCY: Readonly<Record<string, string>> = { "£": "GBP", $: "USD", "€": "EUR" };
const SCALE: Readonly<Record<string, number>> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mn: 1e6,
  million: 1e6,
  bn: 1e9,
  billion: 1e9,
};
const UNITS: readonly (readonly [RegExp, string])[] = [
  [/^\s?%|^\s?per\s?cent\b/iu, "%"],
  [/^[\s-]?(?:calendar |working |business )?days?\b/iu, "day"],
  [/^[\s-]?weeks?\b/iu, "week"],
  [/^[\s-]?months?\b/iu, "month"],
  [/^[\s-]?years?\b/iu, "year"],
  [/^\s?(?:hours?|hrs?)\b/iu, "hour"],
  [/^\s?(?:m2|m²|sq\.? ?m|square metres?)(?![\p{L}\p{N}])/iu, "m2"],
  [/^\s?(?:m3|m³|cu\.? ?m|cubic metres?)(?![\p{L}\p{N}])/iu, "m3"],
  [/^\s?(?:mm|millimetres?)\b/iu, "mm"],
  [/^\s?(?:km|kilometres?)\b/iu, "km"],
  [/^\s?(?:m|metres?)\b/iu, "m"],
  [/^\s?(?:kg|kilograms?)\b/iu, "kg"],
  [/^\s?(?:tonnes?|t)\b/iu, "tonne"],
];
const NUMBER = /(?<![\p{L}\p{N}.,])\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?<![\p{L}\p{N}.,])\d+(?:\.\d+)?/gu;
const WORD_NUMBERS = "one two three four five six seven eight nine ten eleven twelve".split(" ");
const WORD_NUMBER = new RegExp(`\\b(${WORD_NUMBERS.join("|")})(?=[\\s-])`, "giu");
/** A number after one of these is a label, not an amount. */
const LABEL_BEFORE =
  /(?:\b(?:appendi(?:x|ces)|annex|chapter|clauses?|exhibits?|tab|figures?|fig|footnotes?|fn|invoices?|item|notes?|n|no|nos|numbers?|pages?|pp?|paras?|paragraphs?|parts?|ref|revisions?|rev|schedules?|sections?|steps?|tables?|volume|vol|windows?|phases?|stages?|events?|zones?|levels?|blocks?|options?)\.?\s*|[#/]|\b[A-Z]{1,5}-?)$/iu;

function unitAfter(text: string, end: number): { unit: string; end: number } {
  const rest = text.slice(end, end + 24);
  for (const [pattern, unit] of UNITS) {
    const match = pattern.exec(rest);
    if (match !== null) return { unit, end: end + match[0].length };
  }
  return { unit: "", end };
}

/** Every figure, leaving out dates, years and the numbers of labels such as "Figure 4". */
export function figuresIn(text: string): Figure[] {
  const dates = datesIn(text);
  const figures: Figure[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const digits = match[0];
    let start = match.index;
    let end = start + digits.length;
    if (dates.some((date) => start < date.end && date.start < end)) continue;
    const before = text.slice(Math.max(0, start - 24), start);
    const symbol = /([£$€]|\b(?:GBP|USD|EUR|AUD|HKD|SGD|AED|QAR)\s?)\s?$/u.exec(before);
    if (symbol === null && LABEL_BEFORE.test(before)) continue;
    let value = Number(digits.replace(/,/gu, ""));
    let precision = 0.5 * 10 ** -(digits.split(".")[1]?.length ?? 0);
    let rounded = digits.includes(".");
    let unit = "";
    if (symbol !== null) {
      unit = CURRENCY[symbol[1]?.trim() ?? ""] ?? symbol[1]?.trim() ?? "";
      start -= symbol[0].length;
      // Pence are exact; only thousands and millions are rounded.
      rounded = false;
    }
    const scale = /^\s?(thousand|million|billion|bn|mn|k|m)(?![\p{L}\p{N}²³])/iu.exec(
      text.slice(end, end + 12),
    );
    const word = scale?.[1]?.toLowerCase() ?? "";
    if (scale !== null && (symbol !== null || word.length > 2 || word === "bn")) {
      const factor = SCALE[word] ?? 1;
      value *= factor;
      precision *= factor;
      rounded = true;
      end += scale[0].length;
    }
    if (unit === "") ({ unit, end } = unitAfter(text, end));
    // 0.9 is an exact factor; 0.33 stands for a third.
    if (unit === "" && scale === null) rounded = (digits.split(".")[1]?.length ?? 0) > 1;
    if (unit === "" && /^(?:19|20)\d\d$/u.test(digits)) continue;
    figures.push({ raw: text.slice(start, end), value, unit, precision, rounded, start, end });
  }
  for (const match of text.matchAll(WORD_NUMBER)) {
    const end = match.index + match[0].length;
    const measured = unitAfter(text, end);
    if (measured.unit === "") continue;
    figures.push({
      raw: text.slice(match.index, measured.end),
      value: WORD_NUMBERS.indexOf((match[1] ?? "").toLowerCase()) + 1,
      unit: measured.unit,
      precision: 0.5,
      rounded: false,
      start: match.index,
      end: measured.end,
    });
  }
  return figures.sort((left, right) => left.start - right.start);
}

/** Whether rounding to the places shown explains any difference. */
export function sameFigure(a: Figure, b: Figure): boolean {
  if (a.unit !== b.unit) return false;
  const allowed = Math.max(a.rounded ? a.precision : 0, b.rounded ? b.precision : 0);
  return Math.abs(a.value - b.value) <= allowed + 1e-9;
}

const PREFIX: Readonly<Record<string, string>> = { GBP: "£", USD: "$", EUR: "€" };

/** The worked answer, written the way the report writes its own. */
export function writtenFigure(value: number, like: Pick<Figure, "unit">): string {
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
  return `${number} ${like.unit}${like.unit.length > 2 && value !== 1 ? "s" : ""}`;
}
