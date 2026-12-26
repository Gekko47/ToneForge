/**
 * The part of Substance that needs no AI (SB-13, SB-20): dates, sums, tables and the
 * figures of a claim, worked out again on this computer.
 *
 * It reports what the working comes to. It never says which figure is right.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { readableText, reportPlace, type ReadableText, type ReportedPlace } from "../reportPlace";
import { checkClaim } from "./claim";
import { checkCalendar, checkIntervals } from "./dates";
import { checkSums } from "./sums";
import { checkTable, type TableText } from "./tables";
import type { FigureDifference } from "./types";

export const FIGURES_RULE_ID = "figures/workedAgain";
export const FIGURE_CATEGORIES = {
  date: "figures.date",
  sum: "figures.sum",
  table: "figures.table",
  claim: "figures.claim",
} as const;
const REASON = "Only you know which figure is right. Edit it in Word.";

export interface FigureReview {
  readonly findings: readonly ReportedPlace[];
  readonly dates: number;
  readonly sums: number;
  readonly tableTotals: number;
  /** Working that could be read more than one way, or could not be placed. */
  readonly unread: number;
}

/** Where each table's cells are among the paragraphs, when every one can be found. */
function placeCells(table: TableText, entries: readonly ReadableText[], from: number) {
  const cells = table.rows.flatMap((row, r) =>
    row.flatMap((text, c) => (text.trim() === "" ? [] : [{ key: `${r}:${c}`, text: text.trim() }])),
  );
  if (cells.length === 0) return null;
  const at = entries.findIndex(
    (_entry, i) => i >= from && cells.every((cell, n) => entries[i + n]?.text.trim() === cell.text),
  );
  if (at < 0) return null;
  return { next: at + cells.length, at, keys: cells.map(({ key }) => key) };
}

export function checkFigures(
  nodes: readonly DocumentNode[],
  tables: readonly (TableText | null)[],
): FigureReview {
  const entries = readableText(nodes);
  const findings: ReportedPlace[] = [];
  const report = (entry: ReadableText, difference: FigureDifference): void => {
    const { start, end, kind, message } = difference;
    if (entry.quoted(start, end)) return;
    const finding = reportPlace({
      ruleId: FIGURES_RULE_ID,
      category: FIGURE_CATEGORIES[kind],
      node: entry.node,
      start,
      end,
      message,
      classification: "internal_inconsistency",
      correctionReason: REASON,
      group: message,
    });
    if (finding !== null) findings.push(finding);
  };
  let [dates, sums, tableTotals, unread] = [0, 0, 0, 0];
  entries.forEach((entry) => {
    if (!/\d/u.test(entry.text)) return;
    const [calendar, intervals, worked] = [checkCalendar, checkIntervals, checkSums].map((check) =>
      check(entry.text),
    );
    [calendar, intervals, worked].forEach((check) =>
      check?.differences.forEach((difference) => report(entry, difference)),
    );
    dates += calendar?.read ?? 0;
    sums += (intervals?.read ?? 0) + (worked?.read ?? 0);
    unread += (intervals?.unread ?? 0) + (worked?.unread ?? 0);
  });
  let from = 0;
  tables.forEach((table) => {
    if (table === null) {
      unread += 1;
      return;
    }
    const check = checkTable(table);
    const placed = placeCells(table, entries, from);
    if (placed !== null) from = placed.next;
    tableTotals += check.read;
    unread += check.unread;
    check.differences.forEach(({ row, column, message }) => {
      const offset = placed?.keys.indexOf(`${row}:${column}`) ?? -1;
      const entry = placed === null || offset < 0 ? undefined : entries[placed.at + offset];
      if (entry === undefined) unread += 1;
      else report(entry, { kind: "table", start: 0, end: entry.text.trimEnd().length, message });
    });
  });
  checkClaim(entries).forEach((difference) => report(difference.entry, difference));
  findings.sort((left, right) => left.range.start - right.range.start);
  return { findings, dates, sums, tableTotals, unread };
}
