/**
 * The accept-all text in the characters `body.text` uses (ADR-0206).
 *
 * `getReviewedText("Current")` leaves tracked deletions out, but it is not simply
 * `body.text` with those runs removed. It also carries what Word keeps between the
 * characters: a link's or contents list's hidden field code, `<` and `>` around a
 * content control, `/` where a picture or text box is anchored, and `\r\n` for the end
 * of a table row. Read as the document's own words, a field code became findings, and
 * the first such mark stopped every later paragraph from being placed.
 *
 * So the reviewed view is used only to learn which characters of `body.text` are
 * deleted. The text returned is `body.text` without them. Pure: no Word here.
 */

export interface TextRun {
  start: number;
  end: number;
}

export interface AcceptAllText {
  text: string;
  /** The tracked deletions, in `body.text` offsets, in order. */
  deleted: readonly TextRun[];
}

const FIELD_START = "\u0013";
const FIELD_RESULT = "\u0014";
const FIELD_END = "\u0015";
const isBreak = (char: string | undefined): boolean =>
  char !== undefined && /[\r\n\t\u0007]/.test(char);
/** What Word writes for a content control's edges and an anchored object. */
/** Anything but marks and breaks. */
const HAS_WORDS = /[^\r\n\t\u0007<>/]/;
const isMark = (char: string | undefined): boolean => char === "<" || char === ">" || char === "/";

/** A field shows only its result; its code is an instruction to Word. */
function withoutFieldCodes(text: string): string {
  if (!text.includes(FIELD_START)) return text;
  const inCode: boolean[] = [];
  return text
    .split("")
    .filter((char) => {
      if (char === FIELD_START) inCode.push(true);
      else if (char === FIELD_RESULT) inCode.splice(-1, 1, false);
      else if (char === FIELD_END) inCode.pop();
      else return !inCode.includes(true);
      return false;
    })
    .join("");
}

function breakRunEnd(text: string, from: number): number {
  let end = from;
  while (isBreak(text[end])) end += 1;
  return end;
}

/** Whether both texts carry on alike for `length` characters, allowing for marks. */
function carriesOn(
  reviewed: string,
  raw: string,
  reviewedFrom: number,
  rawFrom: number,
  length: number,
): boolean {
  let at = reviewedFrom;
  let rawAt = rawFrom;
  let matched = 0;
  while (matched < length) {
    if (at >= reviewed.length) return matched > 0 || rawAt >= raw.length;
    // `body.text` leaves out the last paragraph's mark, and has nothing after it.
    if (rawAt >= raw.length) return matched > 0 && !HAS_WORDS.test(reviewed.slice(at));
    if (reviewed[at] === raw[rawAt]) {
      matched += 1;
      rawAt += 1;
    } else if (isBreak(reviewed[at]) && isBreak(raw[rawAt])) {
      return matched > 0;
    } else if (!isMark(reviewed[at])) {
      return false;
    }
    at += 1;
  }
  return true;
}

/** How many characters must agree, and how far ahead to look: near and certain first. */
const SEARCHES: readonly (readonly [length: number, reach: number])[] = [
  [24, 2_000],
  [8, 300],
  [24, Infinity],
  [8, Infinity],
  [3, Infinity],
  [1, Infinity],
];

/** Where the two texts agree again after a difference, or null when they do not. */
function resume(
  reviewed: string,
  raw: string,
  at: number,
  rawAt: number,
): { reviewed: number; raw: number } | null {
  let found: { reviewed: number; raw: number } | null = null;
  SEARCHES.some(([length, reach]) => {
    const agrees = (from: number, rawFrom: number): boolean => {
      if (!carriesOn(reviewed, raw, from, rawFrom, length)) return false;
      found = { reviewed: from, raw: rawFrom };
      return true;
    };
    // A character only the reviewed view has is a mark, whatever Word calls it.
    if (length >= 8 && agrees(at + 1, rawAt)) return true;
    const last = Math.min(raw.length - 1, rawAt + reach);
    let from = rawAt;
    while (from <= last) {
      if (raw[from] === reviewed[at] && agrees(at, from)) return true;
      if (isMark(reviewed[at]) && agrees(at + 1, from)) return true;
      from += 1;
    }
    return false;
  });
  return found;
}

/** Whether a cut here falls between words and not inside one. */
const betweenWords = (raw: string, at: number): boolean =>
  !(/\w/.test(raw.charAt(at - 1)) && /\w/.test(raw.charAt(at)));

/**
 * The same text is left whichever of two equal letters is the deleted one. Prefer the
 * reading that deletes whole words, as an author does.
 */
function wholeWords(raw: string, run: TextRun): TextRun {
  let { start, end } = run;
  if (betweenWords(raw, end)) return run;
  while (start > 0 && !betweenWords(raw, start) && raw[start - 1] === raw[end - 1]) {
    start -= 1;
    end -= 1;
  }
  return betweenWords(raw, start) ? { start, end } : run;
}

/** Null when the two views cannot be reconciled, so the caller must not trust either. */
export function acceptAllText(reviewedView: string, raw: string): AcceptAllText | null {
  // Two texts that differ only in the last paragraph's mark hold no deletion.
  if (reviewedView === raw || reviewedView === `${raw}\r`) return { text: raw, deleted: [] };
  const reviewed = raw.includes(FIELD_START) ? reviewedView : withoutFieldCodes(reviewedView);
  const deleted: TextRun[] = [];
  const remove = (start: number, end: number): void => {
    if (end > start) deleted.push(wholeWords(raw, { start, end }));
  };
  let at = 0;
  let rawAt = 0;
  while (rawAt < raw.length) {
    if (at >= reviewed.length) {
      remove(rawAt, raw.length);
      break;
    }
    if (reviewed[at] === raw[rawAt]) {
      at += 1;
      rawAt += 1;
    } else if (isBreak(reviewed[at]) && isBreak(raw[rawAt])) {
      const end = breakRunEnd(reviewed, at);
      const rawEnd = breakRunEnd(raw, rawAt);
      if (reviewed.slice(at, end).includes("\n")) {
        // The end of a table row, which the two views write differently.
        at = end;
        rawAt = rawEnd;
      } else {
        const next = raw.indexOf(reviewed.charAt(at), rawAt);
        const kept = next >= 0 && next < rawEnd ? next : rawEnd;
        remove(rawAt, kept);
        if (kept === rawEnd) at = end;
        rawAt = kept;
      }
    } else {
      const next = resume(reviewed, raw, at, rawAt);
      if (next === null) {
        // Nothing but marks and paragraph ends is left, so the rest is deleted.
        if (HAS_WORDS.test(reviewed.slice(at))) return null;
        remove(rawAt, raw.length);
        break;
      }
      remove(rawAt, next.raw);
      at = next.reviewed;
      rawAt = next.raw;
    }
  }
  // Words the reviewed view still has are words `body.text` does not.
  if (at < reviewed.length && HAS_WORDS.test(reviewed.slice(at))) return null;
  return { text: without(raw, deleted), deleted };
}

function without(raw: string, runs: readonly TextRun[]): string {
  let from = 0;
  const kept = runs.map((run) => {
    const part = raw.slice(from, run.start);
    from = Math.max(from, run.end);
    return part;
  });
  return kept.join("") + raw.slice(from);
}

/** One of Word's own revisions, in the order it lists them, in `body.text` offsets. */
export interface ListedRevision extends TextRun {
  type: string;
  text: string;
}

/**
 * The first deletion, when only inserted text comes before it in the whole body.
 * Null unless every listed revision up to its end holds the characters at its place.
 */
function openingDeletion(raw: string, listed: readonly ListedRevision[]): TextRun | null {
  let at = 0;
  let start: number | null = null;
  for (const revision of listed) {
    const isDeletion = revision.type === "Deleted";
    if (!isDeletion && (revision.type !== "Added" || start !== null)) break;
    if (revision.start !== at || raw.slice(at, revision.end) !== revision.text) break;
    if (isDeletion) start ??= at;
    at = revision.end;
  }
  // Word reads a deletion with nothing before it correctly.
  return start === null || start === 0 ? null : { start, end: at };
}

/**
 * Word's reviewed view keeps a deletion that follows inserted text at the very start of
 * the body, so a rewritten first paragraph read as its new text and then its old text.
 * Word's list of revisions does name it, and is believed only for that one run.
 */
export function withOpeningDeletion(
  read: AcceptAllText,
  raw: string,
  listed: readonly ListedRevision[],
): AcceptAllText {
  const opening = openingDeletion(raw, listed);
  if (opening === null) return read;
  const [first] = read.deleted;
  // Already left out: at this place, or as an equal copy of the same words further on.
  if (
    first !== undefined &&
    (first.start < opening.end || without(raw, [first]) === without(raw, [opening]))
  ) {
    return read;
  }
  const deleted = [opening, ...read.deleted];
  return { text: without(raw, deleted), deleted };
}

/**
 * Which characters are deleted. When a word is deleted beside the same word, the two
 * views cannot say which of them went, but Word's own list of revisions can. That list
 * is used only when removing its runs gives exactly the accept-all text: it leaves out
 * some revisions, and its offsets count hidden marks.
 */
export function deletedRuns(
  views: { fullText: string; rawText: string; deleted?: readonly TextRun[] },
  reported: readonly TextRun[],
): readonly TextRun[] {
  const { deleted, fullText, rawText } = views;
  if (deleted === undefined) return reported;
  const runs = [...reported].sort((left, right) => left.start - right.start);
  return runs.length > 0 && without(rawText, runs) === fullText ? runs : deleted;
}

/** Where each paragraph's text begins in `body.text`; null where it cannot be told. */
export function paragraphStarts(raw: string, texts: readonly string[]): (number | null)[] {
  let cursor = 0;
  return texts.map((text) => {
    let at = cursor;
    // A table row ends with a mark of its own that belongs to no paragraph.
    while (text !== "" && !raw.startsWith(text, at) && isBreak(raw[at])) at += 1;
    if (!raw.startsWith(text, at)) return null;
    cursor = at + text.length + (isBreak(raw[at + text.length]) ? 1 : 0);
    return at;
  });
}
