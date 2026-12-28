/**
 * Paragraph offsets from the Word range API.
 *
 * `Paragraph.getRange("Whole")` returns the paragraph's own range with `start`/`end`
 * offsets in the raw body text — the same coordinate space `Range.set`/`Range.select`
 * count. This replaces the `indexOf` reconstruction that searched for each paragraph's
 * text, which could mislocate a paragraph whose text appeared earlier in the document.
 *
 * The read is isolated per paragraph: a host that refuses `getRange` for one paragraph
 * costs that paragraph's offsets, not the whole scan. Paragraphs without served offsets
 * fall back to `indexOf` in `buildSnapshot`.
 */
import { describeError, logger } from "../shared/utils/logger";
import { supportsWordApiDesktop14 } from "../shared/office/requirements";

interface OffsetRange {
  load?: (properties: string | string[]) => unknown;
  start?: number;
  end?: number;
}

export type ParagraphOffsets = Array<{ start: number; end: number } | null>;

export async function readParagraphOffsets(
  context: Office.Context,
  paragraphs: readonly { getRange?: (rangeLocation: string) => OffsetRange }[],
): Promise<{ offsets: ParagraphOffsets; syncs: number }> {
  if (!supportsWordApiDesktop14(context)) return { offsets: [], syncs: 0 };
  const ranges = paragraphs.map((paragraph) => {
    if (typeof paragraph.getRange !== "function") return null;
    try {
      const range = paragraph.getRange("Whole");
      range?.load?.(["start", "end"]);
      return range;
    } catch {
      return null;
    }
  });
  try {
    await context.sync();
  } catch (syncError) {
    logger.warn("Paragraph offset sync failed; offsets will be unavailable", {
      ...describeError(syncError),
    });
    // A failed sync leaves every proxy unpopulated, so none of them can be trusted.
    return { offsets: ranges.map(() => null), syncs: 0 };
  }
  return {
    syncs: 1,
    offsets: ranges.map((range) => {
      try {
        if (range && typeof range.start === "number" && typeof range.end === "number") {
          return { start: range.start, end: range.end };
        }
      } catch {
        // One unreadable offset costs that paragraph's offsets, not the scan.
      }
      return null;
    }),
  };
}
