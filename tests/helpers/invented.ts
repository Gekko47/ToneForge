/** Turns the lines of an invented report into the nodes and tables Word would give. */
import { documentOnlyPolicy } from "../../src/analysis/deterministic/documentOnlyPolicy";
import { makeRuleContext } from "../unit/rules/variants/fixtures";
import { buildReport, type Line } from "./numberedReport";

function lineOf(raw: string): Line[] {
  if (raw.startsWith("# ")) return [{ text: raw.slice(2), style: "Heading 1", type: "heading" }];
  if (raw.startsWith("Caption: ")) {
    return [{ text: raw.slice("Caption: ".length), style: "Caption", caption: true }];
  }
  if (raw.startsWith("| ")) return cellsOf(raw).map((text) => ({ text, style: "Table Text" }));
  return [{ text: raw, style: "Report Para" }];
}

/** Word gives each cell as a paragraph of its own, in reading order. */
export const cellsOf = (raw: string): string[] =>
  raw
    .slice(1)
    .split("|")
    .map((cell) => cell.trim());

/** Each run of table rows, as its cells. */
export function tablesIn(lines: readonly string[]): string[][][] {
  const tables: string[][][] = [];
  lines.forEach((raw, i) => {
    if (!raw.startsWith("| ")) return;
    if (lines[i - 1]?.startsWith("| ") === true) tables[tables.length - 1]?.push(cellsOf(raw));
    else tables.push([cellsOf(raw)]);
  });
  return tables;
}

export const inventedNodes = (lines: readonly string[]) => buildReport(lines.flatMap(lineOf)).nodes;

/** Read with no profile, as a first review is. */
export const inventedContext = (lines: readonly string[]) => ({
  ...makeRuleContext({ nodes: inventedNodes(lines) }),
  policy: documentOnlyPolicy(),
});
