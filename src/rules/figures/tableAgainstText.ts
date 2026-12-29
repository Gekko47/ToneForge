/**
 * A figure the text gives for a row of a table, against the figure in that row (SB-9), and
 * a quantity named by a column against that column's total.
 *
 * The sentence must name the row in the table's own words and say plainly what it comes
 * to. Anything that could be another figure for the same thing is left alone.
 */
import { figuresIn, sameFigure, type Figure } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import { quantitiesIn, totalsAgainstText } from "./columnTotals";
import type { TableText } from "./tables";
import type { FigureDifference } from "./types";

export interface TableTextDifference extends FigureDifference {
  readonly entry: ReadableText;
}

interface Row {
  readonly label: string;
  readonly figures: readonly Figure[];
}

/** Nothing else may stand before the row's name: "the scaffold for the roof repairs" is another thing. */
const OPENS =
  /^\s*(?:\[[^\]]{1,12}\]\s*|\(?[\d.]{1,8}\)?\s+)?(?:(?:However|Also|In total),?\s+)?(?:the\s+)?(?:(?:delay|cost|price|value|effect)\s+(?:to|of|for|in)\s+(?:the\s+)?)?$/iu;
/** Said of the thing itself: "Piling cost £4,700", "the delay to the piling was 12 days". */
const COMES_TO =
  /^\W*(?:works?|costs?|item|activity)?\s*(?:(?:has|have|had)\s+)?(?:cost|costs|was|were|is|are|came to|comes to|amounts? to|amounted to|totals?|totalled|took|lasted|accounts for|accounted for|caused|added|(?:is|was) responsible for|contributed|resulted in|led to|delayed (?:the )?(?:works|project|completion|progress) by)\s+$/iu;
/** Another case, a part, a comparison or a rate. */
const ANOTHER =
  /\b(?:if|would|should|could|might|not|never|per|each|every|rate|part|some|further|additional|extra|another|more|less|over|under|below|above|exceed\w*|least|most|up to|initial\w*|original\w*|previous\w*|earlier|later|revised|budget\w*|estimat\w*|forecast\w*|plan\w*|claim\w*|assess\w*|agreed|paid|alleg\w*|according|contend\w*|instead|rather|before|after|excluding|including|without|share|average)\b/iu;
const TOTAL = /\btotals?\b/iu;
/** The figure ends its clause, or is followed by "of delay" only. */
const ENDS = /^(?:\s+of\s+delay)?(?:\s+(?:in (?:all|total)|altogether))?\s*(?:$|[.;:,)])/iu;
/** "I attribute 7 days to the crane." */
const GIVES_TO = /\bI\s+(?:have\s+)?attribute\s+$/iu;
const UNIT_IN_HEADER: readonly (readonly [RegExp, string])[] = [
  [/£|\bGBP\b/u, "£"],
  [/\$|\bUSD\b/u, "$"],
  [/€|\bEUR\b/u, "€"],
];
const LENGTH_IN_HEADER = /\b(days|weeks|months|hours)\b/iu;
const PLAIN_NUMBER = /^\d[\d,]*(?:\.\d+)?$/u;

/** "4,500" under "Cost (£)" is £4,500, and "12" under "Delay (days)" is 12 days. */
export function withUnit(cell: string, header: string): string {
  if (!PLAIN_NUMBER.test(cell)) return cell;
  const symbol = UNIT_IN_HEADER.find(([pattern]) => pattern.test(header))?.[1];
  if (symbol !== undefined) return `${symbol}${cell}`;
  const length = LENGTH_IN_HEADER.exec(header)?.[1];
  return length === undefined ? cell : `${cell} ${length}`;
}

function rowsOf(tables: readonly (TableText | null)[]): Row[] {
  const rows = new Map<string, Row | null>();
  tables.forEach((table) => {
    if (table === null) return;
    const headers = table.rows.slice(0, Math.max(1, table.headerRows));
    table.rows.slice(headers.length).forEach((cells) => {
      const label = (cells.find((cell) => /\p{L}{3,}/u.test(cell)) ?? "").trim();
      if (label.length < 4 || label.length > 80 || TOTAL.test(label)) return;
      const figures = cells.flatMap((cell, column) =>
        cell.trim() === label
          ? []
          : figuresIn(
              withUnit(cell.trim(), headers.map((row) => row[column] ?? "").join(" ")),
            ).filter(({ unit }) => unit !== ""),
      );
      // Two rows of one name cannot be told apart in the text.
      const key = label.toLowerCase();
      rows.set(key, rows.has(key) ? null : { label, figures });
    });
  });
  return [...rows.values()].flatMap((row) =>
    row === null || row.figures.length === 0 ? [] : [row],
  );
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

export function checkTablesAgainstText(
  tables: readonly (TableText | null)[],
  entries: readonly ReadableText[],
  inTable: ReadonlySet<ReadableText>,
): { readonly differences: readonly TableTextDifference[]; readonly read: number } {
  const rows = rowsOf(tables).map((row) => ({
    ...row,
    pattern: new RegExp(`(?<![\\p{L}\\p{N}-])${escaped(row.label)}(?![\\p{L}\\p{N}-])`, "iu"),
  }));
  const quantities = quantitiesIn(tables);
  const differences: TableTextDifference[] = [];
  let read = 0;
  if (rows.length === 0 && quantities.length === 0) return { differences, read };
  entries.forEach((entry) => {
    const { text } = entry;
    if (inTable.has(entry) || !/\d/u.test(text)) return;
    const figures = figuresIn(text);
    sentencesOf(text).forEach(({ start, end }) => {
      const sentence = text.slice(start, end);
      differences.push(...totalsAgainstText(quantities, entry, sentence, start));
      const [figure, another] = figures.filter((each) => each.start >= start && each.end <= end);
      if (figure === undefined || another !== undefined || ANOTHER.test(sentence)) return;
      const [row, second] = rows.filter(({ pattern }) => pattern.test(sentence));
      if (row === undefined || second !== undefined) return;
      const named = row.pattern.exec(sentence);
      const at = start + (named?.index ?? 0);
      const attributed =
        GIVES_TO.test(text.slice(start, figure.start)) &&
        /^\s+to\s+(?:the\s+)?$/iu.test(text.slice(figure.end, at)) &&
        ENDS.test(text.slice(at + row.label.length, end));
      const stated =
        OPENS.test(text.slice(start, at)) &&
        COMES_TO.test(text.slice(at + row.label.length, figure.start)) &&
        ENDS.test(text.slice(figure.end, end));
      if (!attributed && !stated) return;
      const same = row.figures.filter(({ unit }) => unit === figure.unit);
      if (same.length === 0) return;
      read += 1;
      if (same.some((each) => sameFigure(each, figure))) return;
      const given = [...new Set(same.map(({ raw }) => raw))].join(" and ");
      differences.push({
        kind: "table",
        question: "twice",
        entry,
        start: figure.start,
        end: figure.end,
        message: `The text gives ${figure.raw.trim()} for “${row.label}”; the table gives ${given}.`,
      });
    });
  });
  return { differences, read };
}
