/**
 * Where the quotations are in a run of paragraphs (ADR-0182).
 *
 * Double and single marks are read the same way: from an opening mark to its
 * closing mark, through every paragraph between them. A paragraph in the middle
 * may open with a repeated mark. A heading ends a quotation nobody closed, and
 * an opening mark with no closing mark quotes nothing.
 */
import { opensQuote } from "./quoteDirection";

export interface QuotedSpan {
  /** With the marks, where this paragraph holds them. */
  readonly start: number;
  readonly end: number;
  /** The words alone. */
  readonly wordsStart: number;
  readonly wordsEnd: number;
}

export interface QuotationParagraph {
  readonly text: string;
  /** A heading: no quotation runs into it or out of it. */
  readonly alone?: boolean;
}

export interface ParagraphQuotations {
  readonly spans: readonly QuotedSpan[];
  /** The paragraphs its quotations run through, and this one's place among them. */
  readonly group: readonly QuotationParagraph[];
  readonly at: number;
}

interface Place {
  readonly p: number;
  readonly i: number;
}

interface OpenQuotation extends Place {
  /** Read as opening only if it closes in the same paragraph. */
  readonly weak: boolean;
  readonly reopened: Map<number, number>;
  /** A paragraph since then did not repeat the opening mark. */
  plain: boolean;
  /** A mark that is either the closing one or an apostrophe. */
  doubtful: Place | null;
}

type Opening = "strong" | "weak" | null;
type Closing = "sure" | "likely" | "doubtful" | null;

interface MarkKind {
  readonly marks: RegExp;
  opening(text: string, i: number): Opening;
  closing(text: string, i: number, sameParagraph: boolean): Closing;
}

const WORD = /[\p{L}\p{N}]/u;
const isBlank = (char: string): boolean => char.trim().length === 0;
const always = (): boolean => true;

const DOUBLE: MarkKind = {
  marks: /["\u201c\u201d]/g,
  opening(text, i) {
    if (opensQuote(text, i, '"\u201c\u201d', always)) return "strong";
    if (text[i] === "\u201c") return "weak";
    // A mark after a digit is inches; one before a space closed something else.
    return text[i] === '"' && !/\d/.test(text.charAt(i - 1)) && !isBlank(text.charAt(i + 1))
      ? "weak"
      : null;
  },
  closing(text, i, sameParagraph) {
    if (text[i] === "\u201d") return "sure";
    if (text[i] === '"' && sameParagraph) return text[i - 1] === "\\" ? null : "sure";
    return opensQuote(text, i, '"\u201c\u201d', always) ? null : "sure";
  },
};

/** Words that drop their first letters, so the mark before them is an apostrophe. */
const ELISION = /^(?:tis|twas|twere|twill|twould|em|til|bout|cos|coz|n|\d\ds)(?![\p{L}\p{N}])/iu;
/** Endings that take an apostrophe: the dogs' bowl, goin' home, 6' tall. */
const TAKES_APOSTROPHE = /(?:[szx\d]|in|(?<!\p{L})(?:o|an|th|ol|wi))$/iu;

const SINGLE: MarkKind = {
  marks: /['\u2018\u2019]/g,
  opening(text, i) {
    const rest = text.slice(i + 1, i + 9);
    if (text[i] === "\u2019" || isBlank(rest.charAt(0)) || ELISION.test(rest)) return null;
    if (!opensQuote(text, i, "'\u2018\u2019", always)) return null;
    return /^\d\d(?!\d)/.test(rest) ? "weak" : "strong";
  },
  closing(text, i) {
    const before = text.slice(Math.max(0, i - 6), i).replace(/["'\u201c\u201d\u2018\u2019]+$/, "");
    if (isBlank(before.slice(-1)) || WORD.test(text.charAt(i + 1))) return null;
    if (!TAKES_APOSTROPHE.test(before)) return "sure";
    return /^\s+[\p{L}\p{N}]/u.test(text.slice(i + 1, i + 9)) ? "doubtful" : "likely";
  },
};

interface Found {
  readonly open: OpenQuotation;
  readonly close: Place;
}

function scan(paragraphs: readonly QuotationParagraph[], kind: MarkKind): Found[] {
  const found: Found[] = [];
  let open: OpenQuotation | null = null;

  /** Nothing better came, so the doubtful mark was the closing one. */
  const settle = (): void => {
    if (open?.doubtful) found.push({ open, close: open.doubtful });
    open = null;
  };

  paragraphs.forEach(({ text, alone }, p) => {
    if (alone === true) settle();
    if (isBlank(text)) return;
    const first = text.search(/\S/);
    [...text.matchAll(kind.marks)].forEach(({ index: i }) => {
      const opening = kind.opening(text, i);
      if (open !== null && open.p < p && i === first && opening !== null) {
        if (!open.plain && open.doubtful === null) {
          open.reopened.set(p, i);
          return;
        }
        settle();
      }
      if (open === null) {
        if (opening === null) return;
        const weak = opening === "weak";
        open = { p, i, weak, reopened: new Map(), plain: false, doubtful: null };
        return;
      }
      const here = open.p === p;
      const closing = kind.closing(text, i, here);
      if (closing === "sure" || (closing === "likely" && (here || open.doubtful === null))) {
        found.push({ open, close: { p, i } });
        open = null;
      } else if (closing !== null) {
        if (open.doubtful === null || open.doubtful.p === p) open.doubtful = { p, i };
      } else if (opening !== null && (!here || open.doubtful !== null)) {
        settle();
        open = {
          p,
          i,
          weak: opening === "weak",
          reopened: new Map(),
          plain: false,
          doubtful: null,
        };
      }
    });
    if (open !== null) {
      const current: OpenQuotation = open;
      if (current.weak || alone === true) settle();
      else if (current.p < p && !current.reopened.has(p)) current.plain = true;
    }
  });
  settle();
  return found;
}

/** The quotations in each paragraph, in the order given. */
export function readQuotations(paragraphs: readonly QuotationParagraph[]): ParagraphQuotations[] {
  const spans: QuotedSpan[][] = paragraphs.map(() => []);
  // The first paragraph each one is joined to by a quotation.
  const joined = paragraphs.map((_paragraph, p) => p);
  [DOUBLE, SINGLE]
    .flatMap((kind) => scan(paragraphs, kind))
    .forEach(({ open, close }) => {
      paragraphs.slice(open.p, close.p + 1).forEach(({ text }, offset) => {
        const p = open.p + offset;
        joined[p] = Math.min(joined[p] ?? p, open.p);
        const mark = p === open.p ? open.i : open.reopened.get(p);
        const wordsEnd = p === close.p ? close.i : text.length;
        const end = p === close.p ? close.i + 1 : text.length;
        const start = mark ?? 0;
        const wordsStart = mark === undefined ? 0 : mark + 1;
        if (end > start) spans[p]?.push({ start, end, wordsStart, wordsEnd });
      });
    });

  // One quotation can begin in the paragraph where another ends.
  joined.forEach((head, p) => {
    joined[p] = head === p ? p : (joined[head] ?? head);
  });
  const lastOf = new Map<number, number>();
  joined.forEach((head, p) => lastOf.set(head, p));
  return paragraphs.map((_paragraph, p) => {
    const head = joined[p] ?? p;
    return {
      spans: outermost(spans[p] ?? []),
      group: paragraphs.slice(head, (lastOf.get(head) ?? p) + 1),
      at: p - head,
    };
  });
}

/** A quotation inside another one is part of its words. */
function outermost(spans: readonly QuotedSpan[]): QuotedSpan[] {
  return spans
    .filter(
      (span) =>
        !spans.some(
          (other) => other !== span && other.wordsStart <= span.start && other.wordsEnd >= span.end,
        ),
    )
    .sort((left, right) => left.start - right.start);
}

/** The quotations in one paragraph read by itself. */
export function quotationsIn(text: string): ParagraphQuotations {
  return readQuotations([{ text }])[0] ?? { spans: [], group: [{ text }], at: 0 };
}
