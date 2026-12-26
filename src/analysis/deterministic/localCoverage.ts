/** How far the checks that compare a report with itself could read it. */
import { z } from "zod";

const count = z.number().int().nonnegative();

/** What became of each footnote and endnote. "off" means the user has not asked for them. */
export const NoteCoverageSchema = z.object({
  status: z.enum(["off", "unavailable", "read"]),
  read: count,
  matches: count,
  differs: count,
  unclear: count,
  /** The part of `unclear` whose purpose was not recognised. */
  unidentified: count,
  /** Notes only a reader can compare. Substance may ask about them, with its own permission. */
  explanations: z
    .array(
      z.object({
        kind: z.enum(["footnote", "endnote"]),
        index: count,
        text: z.string(),
        sentence: z.string(),
      }),
    )
    .optional(),
});
export type NoteCoverage = z.infer<typeof NoteCoverageSchema>;

/** The dates and sums worked out again. */
export const FigureCoverageSchema = z.object({
  dates: count,
  sums: count,
  tableTotals: count,
  /** Working that could be read more than one way. */
  unread: count,
});
export type FigureCoverage = z.infer<typeof FigureCoverageSchema>;

/** The report's own list of documents, compared with what it cites. */
export const SourceCoverageSchema = z.object({
  /** "partial": the end of a very long document was not read, so nothing was compared. */
  status: z.enum(["none", "partial", "read"]),
  compared: count,
  unread: count,
});
export type SourceCoverage = z.infer<typeof SourceCoverageSchema>;
