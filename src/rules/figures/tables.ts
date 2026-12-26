/** Totals, products and differences in a table (SB-13, SB-20). */
import { NOTHING, type FigureCheck } from "./types";

export interface TableText {
  /** Rows of cells, header first. */
  readonly rows: readonly (readonly string[])[];
  readonly headerRows: number;
}

export interface CellDifference {
  readonly row: number;
  readonly column: number;
  readonly message: string;
}

export interface TableCheck extends Omit<FigureCheck, "differences"> {
  readonly differences: readonly CellDifference[];
}

interface Amount {
  readonly value: number;
  readonly places: number;
  readonly symbol: string;
}

const NIL = /^(?:[-–—]|nil|n\/a|none)$/iu;
const AMOUNT =
  /^(\()?\s*(-|−)?\s*(£|\$|€|[A-Z]{3}\s)?\s*(-|−)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(?:days?|weeks?|hours?|months?)?\s*(\))?$/iu;

/** Null for words, and for anything not plainly one number. */
function amountOf(cell: string): Amount | null {
  const text = cell.replace(/\u00a0/gu, " ").trim();
  if (text === "" || NIL.test(text)) return { value: 0, places: 0, symbol: "" };
  const match = AMOUNT.exec(text);
  if (match === null) return null;
  const [, open, minus, symbol = "", inner, whole = "", part = "", close] = match;
  if ((open === undefined) !== (close === undefined)) return null;
  const size = Number(whole.replace(/,/gu, "") + part);
  const negative = open !== undefined || minus !== undefined || inner !== undefined;
  return {
    value: negative ? -size : size,
    places: Math.max(0, part.length - 1),
    symbol: symbol.trim(),
  };
}

function written(value: number, like: Amount): string {
  const places = Math.max(like.places, Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2);
  const number = Math.abs(value).toLocaleString("en-GB", {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  });
  return `${value < 0 ? "-" : ""}${like.symbol}${/^[A-Z]{3}$/u.test(like.symbol) ? " " : ""}${number}`;
}

const TOTAL = /^(?:grand\s+|overall\s+|net\s+)?totals?\b(?!\s+(?:number|float)\b)/iu;
const CLOSING = /^(?:net\s+)?(?:sum|amount|balance)\s+(?:due|claimed|payable)\b/iu;
const SUBTOTAL = /^sub-?\s?totals?\b/iu;
const TAKEN_AWAY = /\b(?:less|deduct\w*|credit|minus)\b/iu;
/** Columns whose figures are not added up. */
const NOT_ADDED =
  /%|\b(?:rate|price|per|percent\w*|share|margin|date|year|no|ref|reference|item|unit|average|mean|index|factor|cumulative|running|balance|window|start|end|finish|page|clause|exhibit)\b/iu;
const QUANTITY = /^(?:qty|quantity|quantities|hours|days|weeks|months|number)\b/iu;
const RATE = /\b(?:rate|price|unit cost|per (?:hour|day|week|month))\b/iu;
const PRODUCT = /^(?:amount|total|cost|sum|value|charge|price)\b/iu;
const DIFFERENCE = /^(?:difference|variance)\b/iu;

/** Whole pounds may each be rounded; a count of days may not. */
function slackOf(parts: readonly Amount[], total: Amount): number {
  const amounts = [...parts, total].filter(({ value }) => value !== 0);
  const places = Math.min(...amounts.map((a) => a.places));
  const small = amounts.every(({ value }) => Math.abs(value) < 1000);
  if (places === 0 && small && amounts.every(({ symbol }) => symbol === "")) return 1e-6;
  if (amounts.some((a) => a.places === 2) && places === 2) return 0.005 * (parts.length + 1);
  return 0.5 * 10 ** -places * (parts.length + 1) + 1e-6;
}

const sumOf = (parts: readonly Amount[]): number =>
  parts.reduce((sum, { value }) => sum + value, 0);

interface Line {
  readonly amount: Amount;
  readonly label: string;
}

/** Added as they stand, or with the lines called "less" or "credit" taken away. */
function totalsOf(lines: readonly Line[]): number[] {
  const plain = sumOf(lines.map(({ amount }) => amount));
  const taken = lines.filter(({ label, amount }) => TAKEN_AWAY.test(label) && amount.value > 0);
  return taken.length === 0 ? [plain] : [plain - 2 * sumOf(taken.map(({ amount }) => amount))];
}

const isBlank = (cell: string): boolean => cell.trim() === "";
const labelOf = (row: readonly string[]): string =>
  row.find((cell) => /\p{L}{2,}/u.test(cell))?.trim() ?? "";

export function checkTable({ rows, headerRows }: TableText): TableCheck {
  const headers = rows.slice(0, Math.max(1, headerRows));
  const body = rows.map((cells, row) => ({ cells, row })).slice(headers.length);
  const width = Math.max(0, ...rows.map((row) => row.length));
  const headerOf = (column: number): string =>
    headers
      .map((row) => row[column] ?? "")
      .join(" ")
      .trim();
  const differences: CellDifference[] = [];
  let [read, unread] = [0, 0];
  const compare = (
    cell: { row: number; column: number },
    parts: readonly Amount[],
    options: readonly number[],
    total: Amount,
    say: (worked: string, given: string) => string,
  ): void => {
    read += 1;
    const slack = slackOf(parts, total);
    if (options.some((worked) => Math.abs(worked - total.value) <= slack)) return;
    const [worked = 0] = options;
    differences.push({
      ...cell,
      message: say(written(worked, total), written(total.value, total)),
    });
  };

  // Down each column, to each total.
  const columns = Array.from({ length: width }, (_x, column) => column).slice(1);
  const named = body.slice(0, -1).every(({ cells }) => labelOf(cells) !== "");
  const stated = body.some(({ cells }) => TOTAL.test(labelOf(cells)));
  columns.forEach((column) => {
    const header = headerOf(column);
    if (NOT_ADDED.test(header)) return;
    let since: Line[] = [];
    let all: Line[] = [];
    let subtotals: Line[] = [];
    let broken = false;
    body.forEach(({ cells, row }) => {
      const label = labelOf(cells);
      const text = cells[column] ?? "";
      const amount = amountOf(text);
      // A last line called "Sum due", or with no name under lines that all have one, is the total.
      const isUnnamed =
        named &&
        !stated &&
        row === rows.length - 1 &&
        (cells.slice(0, column).every(isBlank) || CLOSING.test(label));
      const isTotal = TOTAL.test(label) || isUnnamed;
      const isSubtotal = SUBTOTAL.test(label);
      if (isTotal || isSubtotal) {
        const lines = isTotal ? all : since;
        if (text.trim() === "") return;
        if (amount === null || broken) {
          unread += 1;
          return;
        }
        if (lines.length < 2) return;
        const options = totalsOf(lines);
        if (isTotal && subtotals.length > 0) options.push(...totalsOf([...subtotals, ...since]));
        const name = header === "" || TOTAL.test(header) ? "This column" : `“${header}”`;
        compare(
          { row, column },
          lines.map((line) => line.amount),
          options,
          amount,
          (worked, given) =>
            `${name} adds up to ${worked}; the ${label.toLowerCase() || "total"} given is ${given}.`,
        );
        if (isSubtotal) subtotals.push({ amount, label });
        else [all, subtotals] = [[], []];
        since = [];
        return;
      }
      if (amount === null || /%/u.test(text)) broken = true;
      else {
        since.push({ amount, label });
        all.push({ amount, label });
      }
    });
  });

  // Across each row: quantity × rate, a stated difference, and a total of like columns.
  const find = (pattern: RegExp, from = 0): number =>
    Array.from({ length: width }, (_x, c) => c).findIndex(
      (c) => c >= from && pattern.test(headerOf(c)),
    );
  const [quantity, rate] = [find(QUANTITY), find(RATE)];
  const product = rate < 0 ? -1 : find(PRODUCT, Math.max(rate, quantity) + 1);
  const gap = find(DIFFERENCE);
  const last = width - 1;
  const across = columns.slice(0, -1);
  const adds =
    rate < 0 &&
    /^(?:row\s+)?total\b/iu.test(headerOf(last)) &&
    across.length >= 2 &&
    across.every((c) => !NOT_ADDED.test(headerOf(c)) && !/claim|assess/iu.test(headerOf(c)));
  body.forEach(({ cells, row }) => {
    if (cells.length < width) return;
    const at = (column: number): Amount | null =>
      (cells[column] ?? "").trim() === "" ? null : amountOf(cells[column] ?? "");
    const isTotal = TOTAL.test(labelOf(cells)) || SUBTOTAL.test(labelOf(cells));
    if (quantity >= 0 && product >= 0 && !isTotal) {
      const [q, r, p] = [at(quantity), at(rate), at(product)];
      if (q !== null && r !== null && p !== null) {
        const slack = 0.5 * 10 ** -q.places * r.value * (q.places > 0 ? 1 : 0);
        const worked = q.value * r.value;
        const near = Math.abs(worked - p.value) <= Math.abs(slack) ? p.value : worked;
        compare(
          { row, column: product },
          [p],
          [near],
          p,
          (comes, given) =>
            `${written(q.value, q)} × ${written(r.value, r)} is ${comes}; the table gives ${given}.`,
        );
      }
    }
    if (gap >= 3) {
      const [a, b, d] = [at(gap - 2), at(gap - 1), at(gap)];
      if (a !== null && b !== null && d !== null) {
        const worked = Math.abs(a.value - b.value);
        compare(
          { row, column: gap },
          [a, b],
          [worked, -worked],
          d,
          (comes, given) =>
            `The difference between ${written(a.value, a)} and ${written(b.value, b)} is ${comes}; the table gives ${given}.`,
        );
      }
    }
    if (adds) {
      const parts = across.map(at);
      const total = at(last);
      if (total === null || parts.some((part) => part === null)) return;
      const amounts = parts.flatMap((part) => (part === null ? [] : [part]));
      compare(
        { row, column: last },
        amounts,
        [sumOf(amounts)],
        total,
        (comes, given) => `This row adds up to ${comes}; the total given is ${given}.`,
      );
    }
  });
  return { ...NOTHING, differences, read, unread };
}
