/** Runs the figure and source checks once per scan, for their findings and their counts. */
import { checkFigures, type FigureReview } from "../../rules/figures/checkFigures";
import { checkSources, type SourceCheck } from "../../rules/integrity/sourceList";
import type { AnalysisContext } from "../analysisContext";
import { noteCoverage } from "./noteReview";
import type { FigureCoverage, SourceCoverage } from "./localCoverage";

const NO_SOURCES: SourceCheck = { findings: [], hasList: false, compared: 0, unread: 0 };

function oncePerScan<T>(run: (context: AnalysisContext) => T): (context: AnalysisContext) => T {
  const known = new WeakMap<object, T>();
  return (context) => {
    const kept = known.get(context.nodes);
    if (kept !== undefined) return kept;
    const result = run(context);
    known.set(context.nodes, result);
    return result;
  };
}

/** Null where a cell holds several paragraphs, so its rows cannot be told apart. */
export const figureReview = oncePerScan((context): FigureReview =>
  checkFigures(
    context.nodes,
    (context.formatting.tables ?? []).map(({ text = "", rowCount, headerRowCount }) => {
      const rows = text.split("\n").map((row) => row.split("\t"));
      return rowCount !== undefined && rows.length !== rowCount
        ? null
        : { rows, headerRows: headerRowCount ?? 1 };
    }),
  ),
);

/** A list at the end of a report cut short would make every source look unlisted. */
export const sourceReview = oncePerScan((context): SourceCheck =>
  context.identity.analysisTruncated ? NO_SOURCES : checkSources(context.nodes),
);

function figureCoverage(context: AnalysisContext): FigureCoverage {
  const { dates, sums, tableTotals, unread } = figureReview(context);
  return { dates, sums, tableTotals, unread };
}

function sourceCoverage(context: AnalysisContext): SourceCoverage {
  const { hasList, compared, unread } = sourceReview(context);
  const status = context.identity.analysisTruncated ? "partial" : hasList ? "read" : "none";
  return { status, compared, unread };
}

/** What each of these checks could read, for What was checked. */
export const selfCheckCoverage = (context: AnalysisContext) => ({
  notes: noteCoverage(context),
  figures: figureCoverage(context),
  sources: sourceCoverage(context),
});
