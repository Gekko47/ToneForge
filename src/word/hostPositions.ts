/**
 * Where a span of `body.text` sits by Word's own count (ADR-0206).
 *
 * `Range.set` counts characters `body.text` leaves out: a field's hidden code, the
 * edges of a content control, the anchor of a picture or text box. After the first of
 * them, a `body.text` offset names a place too early, so nothing beyond a contents list
 * could be shown or changed, and a repeated mark could select the wrong one.
 *
 * Word does say how much text lies between two of its positions, and that only grows,
 * so the place is found by halving. The caller still reads the range back.
 */

import { runInWord } from "../shared/office/officeHelpers";
import { paragraphStarts, type TextRun } from "./acceptAllText";

interface BoundedRange {
  start?: number;
  end?: number;
  text?: string;
  load?: (properties: string | string[]) => unknown;
  set?: (bounds: TextRun) => unknown;
}
interface HostParagraph {
  text?: string;
  load?: (properties: string | string[]) => unknown;
  getRange?: (location: string) => BoundedRange;
}

const PROBES = 16;

function lastIndexWhere<T>(items: readonly T[], matches: (item: T) => boolean): number {
  let index = items.length - 1;
  while (index >= 0 && !matches(items[index] as T)) index -= 1;
  return index;
}

const wholeOf = (body: Office.Body): BoundedRange => body.getRange("Whole") as BoundedRange;

/** Ask for the body's own length. Read it with `countsMore` after the next sync. */
export function requestBodyLength(body: Office.Body): BoundedRange {
  const whole = wholeOf(body);
  whole.load?.(["start", "end"]);
  return whole;
}

/** Whether Word counts more than `body.text` holds, beyond the last paragraph's mark. */
export function countsMore(whole: BoundedRange, text: string): boolean {
  try {
    return typeof whole.end === "number" && whole.end - text.length > 1;
  } catch {
    return false;
  }
}

function itemsOf(body: Office.Body): HostParagraph[] {
  return (body.paragraphs?.items ?? []) as unknown as HostParagraph[];
}

async function readParagraphs(
  context: Office.Context,
  body: Office.Body,
): Promise<HostParagraph[]> {
  body.paragraphs?.load("items");
  await context.sync();
  const items = itemsOf(body);
  items.forEach((paragraph) => paragraph.load?.("text"));
  await context.sync();
  return items;
}

/** How many characters of text lie between `from` and each place asked about. */
async function textLengths(
  context: Office.Context,
  body: Office.Body,
  from: number,
  places: readonly number[],
): Promise<number[]> {
  const ranges = places.map((end) => {
    const range = wholeOf(body);
    range.set?.({ start: from, end });
    range.load?.("text");
    return range;
  });
  await context.sync();
  return ranges.map((range) => range.text?.length ?? 0);
}

/** The first or last place with exactly `length` characters of text before it. */
async function placeAfter(
  context: Office.Context,
  body: Office.Body,
  from: number,
  length: number,
  spare: number,
  which: "first" | "last",
): Promise<number> {
  // Invariant: the place wanted is always between `low` and `high`, both included.
  let low = from + length;
  let high = low + spare;
  while (low < high) {
    const step = Math.max(1, Math.ceil((high - low) / PROBES));
    // Every place strictly above `low`, or strictly below `high`, that is asked about.
    const count = Math.ceil((high - low) / step);
    const places = Array.from({ length: count }, (_unused, index) =>
      which === "last" ? Math.min(high, low + (index + 1) * step) : low + index * step,
    );
    const lengths = await textLengths(context, body, from, places);
    if (which === "last") {
      const beyond = lengths.findIndex((read) => read > length);
      const within = (beyond < 0 ? count : beyond) - 1;
      const next = places[within] ?? low;
      high = beyond < 0 ? next : (places[beyond] ?? high) - 1;
      low = next;
    } else {
      const reached = lengths.findIndex((read) => read >= length);
      const short = places[(reached < 0 ? count : reached) - 1];
      high = reached < 0 ? high : (places[reached] ?? high);
      low = short === undefined ? low : short + 1;
      if (reached === 0) high = low;
    }
  }
  return low;
}

/** The paragraph holding a `body.text` offset, and where it starts in both counts. */
async function paragraphAt(
  context: Office.Context,
  items: readonly HostParagraph[],
  text: string,
  offset: number,
): Promise<{ textStart: number; hostStart: number; spare: number } | undefined> {
  const starts = paragraphStarts(
    text,
    items.map((paragraph) => paragraph.text ?? ""),
  );
  const index = lastIndexWhere(starts, (start) => start !== null && start <= offset);
  const textStart = starts[index];
  const paragraph = items[index];
  const length = paragraph?.text?.length ?? 0;
  if (typeof textStart !== "number" || offset > textStart + length) return undefined;
  const range = paragraph?.getRange?.("Whole");
  range?.load?.(["start", "end"]);
  await context.sync();
  if (typeof range?.start !== "number" || typeof range.end !== "number") return undefined;
  return {
    textStart,
    hostStart: range.start,
    // What Word counts in this paragraph beyond its text and its mark.
    spare: Math.max(0, range.end - range.start - length - 1),
  };
}

/** The same span by Word's count, or undefined when it cannot be placed. */
export async function hostSpan(
  context: Office.Context,
  body: Office.Body,
  text: string,
  span: TextRun,
): Promise<TextRun | undefined> {
  const items = await readParagraphs(context, body);
  const first = await paragraphAt(context, items, text, span.start);
  if (first === undefined) return undefined;
  const place = (
    paragraph: NonNullable<typeof first>,
    offset: number,
    which: "first" | "last",
  ): Promise<number> =>
    placeAfter(
      context,
      body,
      paragraph.hostStart,
      offset - paragraph.textStart,
      paragraph.spare,
      which,
    );
  if (span.start === span.end) {
    const point = await place(first, span.start, "first");
    return { start: point, end: point };
  }
  // Marks on either side stay outside: the start as late as it can be, the end as early.
  const start = await place(first, span.start, "last");
  const last = await paragraphAt(context, items, text, span.end);
  if (last === undefined) return undefined;
  return { start, end: await place(last, span.end, "first") };
}

/** A span by Word's count, as a selection gives it, in `body.text` offsets. */
export async function textSpan(
  context: Office.Context,
  body: Office.Body,
  text: string,
  span: TextRun,
): Promise<TextRun | undefined> {
  const items = await readParagraphs(context, body);
  const ranges = items.map((paragraph) => paragraph.getRange?.("Whole"));
  ranges.forEach((range) => range?.load?.(["start", "end"]));
  await context.sync();
  const index = lastIndexWhere(ranges, (range) => (range?.start ?? Infinity) <= span.start);
  const textStart = paragraphStarts(
    text,
    items.map((paragraph) => paragraph.text ?? ""),
  )[index];
  const hostStart = ranges[index]?.start;
  if (typeof textStart !== "number" || hostStart === undefined) return undefined;
  const [before = 0, through = 0] = await textLengths(context, body, hostStart, [
    span.start,
    span.end,
  ]);
  return { start: textStart + before, end: textStart + through };
}

/**
 * A located target by Word's count, to compare with what Word reports about its own
 * revisions. Unchanged in a document where the two counts agree.
 */
export async function toHostSpan(span: TextRun): Promise<TextRun | undefined> {
  return runInWord(async (context) => {
    const { body } = context.document;
    body.load("text");
    const length = requestBodyLength(body);
    await context.sync();
    const text = body.text ?? "";
    const { start, end } = span;
    return countsMore(length, text) ? hostSpan(context, body, text, span) : { start, end };
  });
}
