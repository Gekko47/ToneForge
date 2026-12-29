/**
 * The same cost heads listed twice, with one of them given two amounts.
 *
 * Two lists are one schedule only where at least two heads agree exactly and one differs.
 * A party's claim beside the author's assessment differs by design, and is left alone.
 * A table's money column is a list too. It is compared with prose lists only, never with
 * another table.
 */
import { figuresIn, sameFigure, type Figure } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import type { ClaimDifference } from "./claim";
import { isPartys, limitsOf, subjectWords } from "./slots";
import { withUnit } from "./tableAgainstText";
import type { TableText } from "./tables";

interface Head {
  readonly entry: ReadableText;
  readonly label: string;
  readonly figure: Figure;
}

interface List {
  /** A list inside one sentence, whose lead is that sentence. */
  readonly inline?: boolean;
  readonly lead: string;
  readonly heads: Head[];
}

/** A money column of a table. Its cells are never marked, so they need no place. */
interface Column {
  readonly lead: string;
  readonly heads: Pick<Head, "label" | "figure">[];
}

const CURRENCY_UNIT = /^[A-Z]{3}$/u;
const LABEL = String.raw`\p{L}[\p{L}'’&/ -]{1,40}?`;
/** "Paint: £200." on its own. */
const OWN_LINE = new RegExp(String.raw`^\s*(?:[•–-]\s*)?(${LABEL})\s*:\s*$`, "u");
/** ", timber " or " and skip hire " between two amounts of one list. */
const NEXT_HEAD = new RegExp(
  String.raw`^\s*(?:[,;]\s*(?:and\s+)?|and\s+)(${LABEL})\s*(?::\s*|\s+(?:of\s+|at\s+)?)$`,
  "u",
);
const FIRST_HEAD = /([^,:;(.]+?)\s*(?::\s*|\s+(?:of\s+|at\s+)?)$/u;
/** "scaffold, £4,000; paint, £2,500": a comma joins label and amount only between semicolons. */
const COMMA_FIRST = /([^,:;(.]+?)\s*,\s*$/u;
const COMMA_NEXT = new RegExp(String.raw`^\s*;\s*(?:and\s+)?(${LABEL})\s*,\s*$`, "u");
const SPACED: readonly [RegExp, RegExp] = [FIRST_HEAD, NEXT_HEAD];
const COMMAED: readonly [RegExp, RegExp] = [COMMA_FIRST, COMMA_NEXT];
/** A column of figures that were never meant to match the author's own. */
const TOTAL = /\b(?:total\w*|sum|giving|making)\b/iu;
const OTHER_CASE = /\b(?:option|scenario|alternative\w*|if|revised|earlier|previous\w*)\b/iu;

/** "£200 for paint, £350 for timber and £90 for skip hire": each amount before its head. */
const AFTER_HEAD =
  /^\s*(?:for|of|on)\s+(?:the\s+)?([^,;.\d£$€()]{2,40}?)\s*(?:[,;]\s*(?:and\s+)?|\band\s+|\.?\s*$)/u;
/** "The sum comprises ladder hire": the head starts after the verb. */
const LEAD =
  /^.*\b(?:is|are|was|were|comprises?|comes? to|came to|costs?|allow|assess|value|gave|gives|includes?|needed|had)\s+/iu;

const tidy = (label: string): string =>
  label.trim().replace(/(?:\s+(?:is|was|are|at|of|costs?))+$/iu, "");
/** Brackets round an amount join it to its head: "paint (£200), timber (". */
const unbracketed = (gap: string): string => gap.replace(/^\s*\)/u, "").replace(/\s*\($/u, " ");

/** The first head of an inline list may follow lead words, so only its last words are kept. */
const lastWords = (label: string): string =>
  label.trim().replace(LEAD, "").split(/\s+/u).slice(-4).join(" ");

function inlineLists(
  entry: ReadableText,
  sentence: string,
  figures: readonly Figure[],
  [firstHead, nextHead]: readonly [RegExp, RegExp],
): List[] {
  const lists: List[] = [];
  let open: Head[] = [];
  let from = 0;
  const close = (): void => {
    if (open.length >= 3) lists.push({ lead: sentence, heads: open });
    open = [];
  };
  figures.forEach((figure) => {
    const gap = unbracketed(sentence.slice(from, figure.start));
    from = figure.end;
    const next = open.length > 0 ? nextHead.exec(gap)?.[1] : undefined;
    if (next !== undefined) {
      open.push({ entry, label: tidy(next), figure });
      return;
    }
    close();
    const first = firstHead.exec(gap.slice(-80))?.[1];
    if (first !== undefined) open.push({ entry, label: tidy(lastWords(first)), figure });
  });
  close();
  return lists;
}

/** Null unless every amount is followed by its head: one order to a list. */
function amountFirst(entry: ReadableText, sentence: string, figures: readonly Figure[]): Head[] {
  const heads = figures.flatMap((figure, i) => {
    const gap = sentence.slice(figure.end, figures[i + 1]?.start ?? sentence.length);
    const label = AFTER_HEAD.exec(gap)?.[1];
    return label === undefined ? [] : [{ entry, label: tidy(label), figure }];
  });
  return figures.length >= 3 && heads.length === figures.length ? heads : [];
}

function listsIn(entries: readonly ReadableText[]): List[] {
  const lists: List[] = [];
  let lines: Head[] = [];
  let lead = "";
  let previous = "";
  const close = (): void => {
    if (lines.length >= 3) lists.push({ lead, heads: lines });
    lines = [];
  };
  entries.forEach((entry) => {
    sentencesOf(entry.text).forEach((span) => {
      const sentence = entry.text.slice(span.start, span.end);
      const figures = figuresIn(sentence).filter(
        ({ unit, start, end }) =>
          CURRENCY_UNIT.test(unit) && !entry.quoted(span.start + start, span.start + end),
      );
      const [figure, second] = figures;
      const line =
        figure !== undefined && second === undefined
          ? OWN_LINE.exec(sentence.slice(0, figure.start))?.[1]
          : undefined;
      if (
        line !== undefined &&
        figure !== undefined &&
        /^\s*[.;]?\s*$/u.test(sentence.slice(figure.end))
      ) {
        if (lines.length === 0) lead = previous;
        // Places are kept against the paragraph, not the sentence.
        const placed = {
          ...figure,
          start: span.start + figure.start,
          end: span.start + figure.end,
        };
        lines.push({ entry, label: tidy(line), figure: placed });
        return;
      }
      close();
      previous = sentence;
      const after = amountFirst(entry, sentence, figures);
      const found =
        after.length > 0
          ? [{ lead: sentence, heads: after }]
          : [SPACED, COMMAED].flatMap((style) => inlineLists(entry, sentence, figures, style));
      found.forEach((list) =>
        lists.push({
          inline: true,
          lead: list.lead,
          heads: list.heads.map((head) => ({
            ...head,
            figure: {
              ...head.figure,
              start: span.start + head.figure.start,
              end: span.start + head.figure.end,
            },
          })),
        }),
      );
    });
  });
  close();
  return lists;
}

function columnsOf({ rows, headerRows }: TableText): Column[] {
  const headers = rows.slice(0, Math.max(1, headerRows));
  const body = rows.slice(headers.length);
  const labelOf = (row: readonly string[]): string =>
    row.find((cell) => /\p{L}{2,}/u.test(cell))?.trim() ?? "";
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_x, column): Column => {
    const lead = headers.map((row) => row[column] ?? "").join(" ");
    const heads = body.flatMap((row) => {
      const label = labelOf(row);
      const [figure, more] = figuresIn(withUnit((row[column] ?? "").trim(), lead));
      return label !== "" &&
        figure !== undefined &&
        more === undefined &&
        CURRENCY_UNIT.test(figure.unit)
        ? [{ label, figure }]
        : [];
    });
    return { lead, heads };
  }).filter(({ heads }) => heads.filter(({ label }) => !TOTAL.test(label)).length >= 3);
}

const nameOf = (label: string): string => label.toLowerCase().replace(/^(?:the|an?|for)\s+/u, "");

/** "Hire of ladders" and "ladder hire" are the same words. */
const wordSet = (label: string): string =>
  nameOf(label)
    .split(/\s+/u)
    .filter((word) => !/^(?:of|the|for)$/u.test(word))
    .map((word) => word.replace(/(?<=\p{L}{3})s$/u, ""))
    .sort()
    .join(" ");

const sameHead = (one: string, two: string): boolean => {
  const [a, b] = [nameOf(one), nameOf(two)];
  return a === b || a.endsWith(` ${b}`) || b.endsWith(` ${a}`) || wordSet(a) === wordSet(b);
};

/** The heads the two lists share: how many agree exactly, and those that differ. */
function match(one: Column, two: List) {
  let agree = 0;
  const differ: [Column["heads"][number], Head][] = [];
  for (const head of two.heads) {
    if (TOTAL.test(head.label)) continue;
    const other = one.heads.find(
      (each) => !TOTAL.test(each.label) && sameHead(each.label, head.label),
    );
    if (other === undefined || other.figure.unit !== head.figure.unit) continue;
    if (sameFigure(other.figure, head.figure)) agree += 1;
    else differ.push([other, head]);
  }
  return { agree, differ };
}

/** Words a list's lead may carry without saying whose or which list it is. */
const LISTING = subjectWords(
  "i we allow assess value identify calculate cost sum made up comprises includes works work price fee bill come gave had needed spent paid total is",
);

/** What a sentence says of its list, its heads and amounts left out. */
const leadOf = ({ lead, heads }: List): Set<string> => {
  const rest = heads.reduce(
    (words, { label, figure }) => words.replace(label, " ").replace(figure.raw, " "),
    lead,
  );
  return new Set([...subjectWords(rest)].filter((word) => !LISTING.has(word)));
};

/** "The kitchen needed" and "the bathroom needed" are two lists by design. */
function otherSubjects(one: Column | List, two: List): boolean {
  if (!("inline" in one) || !one.inline || !two.inline) return false;
  const [a, b] = [leadOf(one as List), leadOf(two)];
  return [...a].some((word) => !b.has(word)) && [...b].some((word) => !a.has(word));
}

function compare(one: Column, two: List, table = false): ClaimDifference | null {
  if (OTHER_CASE.test(one.lead) || OTHER_CASE.test(two.lead)) return null;
  // A party's list, a month, a floor or a quotation is not compared with one that is not.
  if (isPartys(one.lead) !== isPartys(two.lead)) return null;
  if (limitsOf(one.lead, table) !== limitsOf(two.lead)) return null;
  if (otherSubjects(one, two)) return null;
  const { agree, differ } = match(one, two);
  const [pair, another] = differ;
  if (agree < 2 || pair === undefined || another !== undefined) return null;
  const [before, now] = pair;
  const label = before.label.length < now.label.length ? before.label : now.label;
  const totals = [one, two].map(
    (list) => list.heads.find((head) => TOTAL.test(head.label))?.figure.raw,
  );
  const stated = totals.every((total) => total !== undefined)
    ? ` The totals given are ${totals.join(" and ")}.`
    : "";
  const [there, here] = table ? ["in the table", "here"] : ["in one list", "in the other"];
  return {
    kind: "claim",
    question: "twice",
    entry: now.entry,
    start: now.figure.start,
    end: now.figure.end,
    message: `“${label}” is ${before.figure.raw} ${there} and ${now.figure.raw} ${here}; the other heads in both agree.${stated}`,
  };
}

/** Against each table with these heads, unless one of its columns agrees with them all. */
function againstTables(two: List, tables: readonly Column[][]): ClaimDifference | null {
  for (const columns of tables) {
    const agrees = columns.some((column) => {
      const { agree, differ } = match(column, two);
      return agree >= 2 && differ.length === 0;
    });
    if (agrees) continue;
    for (const column of columns) {
      const found = compare(column, two, true);
      if (found !== null) return found;
    }
  }
  return null;
}

export function checkHeads(
  entries: readonly ReadableText[],
  tables: readonly (TableText | null)[],
): ClaimDifference[] {
  const lists = listsIn(entries);
  const columns = tables.flatMap((table) => (table === null ? [] : [columnsOf(table)]));
  return lists.flatMap((two, i) => {
    const tabled = againstTables(two, columns);
    if (tabled !== null) return [tabled];
    for (const one of lists.slice(0, i)) {
      const found = compare(one, two);
      if (found !== null) return [found];
    }
    return [];
  });
}
