/**
 * A quantity a column names, "Overtime hours", against that column's total (SB-9). Only a
 * sentence about the whole is compared: one with a word for the whole, or the author's own
 * finding, and nothing that narrows it.
 */
import type { ReadableText } from "../reportPlace";
import type { TableTextDifference } from "./tableAgainstText";
import type { TableText } from "./tables";

const WHOLE_TOTAL = /^(?:grand\s+|overall\s+)?totals?\b/iu;
const PLAIN_NUMBER = /^\d[\d,]*(?:\.\d+)?$/u;
const UNIT = "(hours|days|weeks)";
/** "Overtime hours", "Overtime (hours)" and "Hours of overtime". */
const UNIT_FIRST = new RegExp(String.raw`^${UNIT}\s+of\s+(\p{L}[\p{L}'’ -]*)$`, "iu");
const UNIT_LAST = new RegExp(String.raw`^(\p{L}[\p{L}'’ -]*?)\s*(?:\(${UNIT}\)|\s${UNIT})$`, "iu");
/** "Working days" names only a basis. */
const BASIS_ONLY = /^(?:calendar|working|business|total)\b/iu;

export interface Quantity {
  /** As the table writes it. */
  readonly header: string;
  readonly kind: string;
  readonly unit: string;
  readonly total: { readonly raw: string; readonly value: number };
  readonly cells: readonly number[];
}

function named(header: string): { kind: string; unit: string } | null {
  const first = UNIT_FIRST.exec(header);
  const last = first === null ? UNIT_LAST.exec(header) : null;
  const kind = (first?.[2] ?? last?.[1] ?? "").trim().toLowerCase();
  const unit = (first?.[1] ?? last?.[2] ?? last?.[3] ?? "").toLowerCase();
  return kind === "" || BASIS_ONLY.test(kind) ? null : { kind, unit };
}

const numberIn = (cell: string): number =>
  PLAIN_NUMBER.test(cell.trim()) ? Number(cell.replace(/,/gu, "")) : NaN;

/** Columns whose quantity one table alone has, with the total it gives. */
export function quantitiesIn(tables: readonly (TableText | null)[]): Quantity[] {
  const found = new Map<string, Quantity | null>();
  tables.forEach((table) => {
    if (table === null) return;
    const headers = table.rows.slice(0, Math.max(1, table.headerRows));
    const body = table.rows.slice(headers.length);
    const totals = body.filter((row) =>
      WHOLE_TOTAL.test((row.find((cell) => /\p{L}{3,}/u.test(cell)) ?? "").trim()),
    );
    (headers.at(-1) ?? []).forEach((cell, column) => {
      const read = named(cell.trim());
      if (read === null) return;
      const key = `${read.kind} ${read.unit}`;
      const value = numberIn(totals[0]?.[column] ?? "");
      const quantity =
        totals.length !== 1 || Number.isNaN(value) || found.has(key)
          ? null
          : {
              ...read,
              header: cell.trim(),
              total: { raw: totals[0]?.[column]?.trim() ?? "", value },
              cells: body.map((row) => numberIn(row[column] ?? "")),
            };
      found.set(key, quantity);
    });
  });
  return [...found.values()].flatMap((quantity) => (quantity === null ? [] : [quantity]));
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const NUMBER = String.raw`(?<![\p{L}\p{N}.,])(\d[\d,]*(?:\.\d+)?)`;
const WHOLE = /\b(?:totals?|totalled|in all|altogether)\b/iu;
const OWN = /\bI\s+(?:(?:therefore|accordingly|have)\s+)?(?:allow|assess|identify|calculate)\b/u;
/** All that may stand beside the quantity; any other word may narrow it. */
const PLAIN = new Set(
  "a all accordingly allow altogether amount and are assess assessed calculate calculated come comes came have i identify identified in is it of so the therefore there to total totals totalled was were which worked".split(
    " ",
  ),
);

export function totalsAgainstText(
  quantities: readonly Quantity[],
  entry: ReadableText,
  sentence: string,
  from: number,
): TableTextDifference[] {
  if (!WHOLE.test(sentence) && !OWN.test(sentence)) return [];
  return quantities.flatMap(({ header, kind, unit, total, cells }): TableTextDifference[] => {
    const words = escaped(kind).replace(/\s+/gu, "\\s+");
    const pattern = new RegExp(
      String.raw`${NUMBER}\s+(?:${words}\s+${unit}|${unit}\s+of\s+${words})(?![\p{L}])`,
      "giu",
    );
    const [match, second] = [...sentence.matchAll(pattern)];
    if (match === undefined || second !== undefined) return [];
    const rest = sentence.replace(match[0], " ").toLowerCase();
    if (/[\d%]/u.test(rest)) return [];
    if ((rest.match(/\p{L}+/gu) ?? []).some((word) => !PLAIN.has(word))) return [];
    const value = Number((match[1] ?? "").replace(/,/gu, ""));
    if (value === total.value || cells.includes(value)) return [];
    const start = from + match.index;
    const message = `The text gives ${match[0]}; the table’s “${header}” total is ${total.raw}.`;
    const at = { start, end: start + match[0].length };
    return [{ kind: "table", question: "twice", entry, ...at, message }];
  });
}
