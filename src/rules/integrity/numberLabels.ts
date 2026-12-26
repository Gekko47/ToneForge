/**
 * Reading the numbers a report shows: "4.12", "(a)", "iv.", "Section 3" (EN-7).
 *
 * Pure string helpers. A letter such as "i" can be a letter or a roman numeral, so a
 * label carries every reading it allows and two labels are compared on the readings
 * they share.
 */

type Reading = "number" | "letter" | "roman";

export interface NumberLabel {
  /** Everything before the last part, such as "4." in "4.12"; empty for "12" or "(a)". */
  readonly prefix: string;
  /** The label without brackets, words or closing punctuation, such as "4.12" or "a". */
  readonly display: string;
  readonly values: ReadonlyMap<Reading, number>;
}

const LABEL_RE =
  /^(?:(?:section|part|chapter|paragraph|para\.?|clause)\s+)?[([]?((?:(?:\d+|[A-Za-z])\.)*)(\d+|[a-z]{1,6}|[A-Z]{1,6})[.):\]]*$/iu;
const ROMAN_RE = /^(?=.)m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/u;
const ROMAN_VALUES: Readonly<Record<string, number>> = {
  i: 1,
  v: 5,
  x: 10,
  l: 50,
  c: 100,
  d: 500,
  m: 1000,
};

function romanValue(text: string): number | null {
  if (!ROMAN_RE.test(text)) return null;
  const digits = [...text].map((letter) => ROMAN_VALUES[letter] ?? 0);
  return digits.reduce(
    (total, value, index) => total + (value < (digits[index + 1] ?? 0) ? -value : value),
    0,
  );
}

/** Word counts a…z, then aa, bb, cc. */
function letterValue(text: string): number | null {
  const first = text.charAt(0);
  if ([...text].some((letter) => letter !== first)) return null;
  return first.charCodeAt(0) - 96 + 26 * (text.length - 1);
}

export function parseNumberLabel(label: string): NumberLabel | null {
  const match = LABEL_RE.exec(label.trim());
  const last = match?.[2];
  if (match === null || last === undefined) return null;
  const prefix = match[1] ?? "";
  const values = new Map<Reading, number>();
  if (/^\d+$/u.test(last)) values.set("number", Number(last));
  else {
    const lower = last.toLowerCase();
    const letter = letterValue(lower);
    const roman = romanValue(lower);
    if (letter !== null) values.set("letter", letter);
    if (roman !== null) values.set("roman", roman);
  }
  return values.size === 0 ? null : { prefix, display: `${prefix}${last}`, values };
}

export type Step = "next" | "same" | "gap" | "restart" | "back" | "unrelated";

/** How `current` follows `previous`, taking the kindest reading they share. */
export function stepBetween(previous: NumberLabel, current: NumberLabel): Step {
  const steps = [...current.values].flatMap(([reading, value]): Step[] => {
    const before = previous.values.get(reading);
    if (before === undefined) return [];
    if (value === before + 1) return ["next"];
    if (value === before) return ["same"];
    if (value > before) return ["gap"];
    return [value === 1 ? "restart" : "back"];
  });
  const kindest: readonly Step[] = ["next", "same", "restart", "gap", "back"];
  return kindest.find((step) => steps.includes(step)) ?? "unrelated";
}

/** The labels skipped between two numbers, or `null` when they are not numbers. */
export function missingBetween(previous: NumberLabel | null, current: NumberLabel): string[] {
  const to = current.values.get("number");
  const from = previous === null ? 0 : previous.values.get("number");
  if (to === undefined || from === undefined) return [];
  return Array.from(
    { length: Math.max(0, to - from - 1) },
    (_unused, index) => `${current.prefix}${from + index + 1}`,
  );
}

const TYPED_LABEL_RE = /^\s*((?:\d+\.)*\d+)([.)]?)\s+(?=["'“‘(]?\p{Lu})/u;

/**
 * A number typed at the start of a paragraph, such as "4.12 The Contractor".
 *
 * The next word must start with a capital, so "3.5 metres of trench" is a measurement.
 * A single number needs its own full stop or bracket, so "12 March" is a date.
 */
export function typedLabelOf(text: string): string | null {
  const match = TYPED_LABEL_RE.exec(text);
  const label = match?.[1];
  if (label === undefined) return null;
  return label.includes(".") || match?.[2] !== "" ? label : null;
}
