/**
 * Source locator v1 — navigates the Word view to a finding without changing
 * document content. Uses the Word range object returned by Body.getRange(),
 * then Range.select() to move the selection. Temporary Range.highlight() is
 * used only when WordApi 1.8 is available.
 *
 * Boundary rule: word/ may import from shared/office, core/domain, and
 * shared/utils. It must never import ai or ui, and it must not mutate text.
 */

import { runInWord } from "../shared/office/officeHelpers";
import { logger } from "../shared/utils/logger";
import { alignReviewedToRaw, locateInRawView, reviewedToRawOffset } from "../shared/utils/text";
import type { Finding } from "../core/domain/Finding";
import { readBodyTextViews, resolveSourceRange } from "./documentReader";
import { quotedSpan } from "./quotedSpan";
import { selectVerifiedRange } from "./verifiedRange";

export interface NavigateOptions {
  finding: Finding;
  highlight?: boolean;
}

export interface NavigateResult {
  navigated: boolean;
  method: "nodeId" | "offsets" | "unsupported";
  message: string;
}

interface NavigableRange extends Office.Range {
  select?: () => void;
  highlight?: () => void;
}

/**
 * Navigate the Word view to the location of a finding.
 *
 * Finding ranges are authoritative character offsets. Node identifiers are
 * carried as review metadata but do not change the navigation strategy until
 * the Word adapter can resolve a node directly. If the host cannot select the
 * requested range, the operation is a safe, logged no-op.
 */
export async function navigateToFinding(options: NavigateOptions): Promise<NavigateResult> {
  const { finding, highlight = true } = options;
  const { unit } = finding.range;

  try {
    const outcome = await runInWord(async (context) => {
      /*
       * Character offsets are the only unit `Range.set` counts. A paragraph,
       * section, table, header, or footer finding counts in its own unit — its
       * `start` is an index, not a character position — so feeding it to `set`
       * selected an unrelated span. That is the "incorrect placement": a
       * paragraph finding at index 2 highlighted characters 2–3. Structural
       * findings resolve to their element's whole range instead.
       */
      if (unit !== "character") {
        const structural = (await resolveStructuralRange(
          context,
          finding,
        )) as NavigableRange | null;
        if (structural === null) {
          return {
            navigated: false,
            method: "unsupported" as const,
            message: `This Word host cannot locate the ${unit} this finding is about.`,
          };
        }
        if (typeof structural.select !== "function") {
          return {
            navigated: false,
            method: "unsupported" as const,
            message: `This Word host cannot select a finding range.`,
          };
        }

        structural.select();
        if (highlight && typeof structural.highlight === "function") {
          structural.highlight();
        }
        await context.sync();

        const structuralPath =
          finding.target !== undefined && finding.target.kind !== "text"
            ? finding.target.structuralPath
            : undefined;
        const resolved = resolveSourceRange(
          finding.nodeIds[0],
          structuralPath,
          undefined,
          undefined,
        );

        return {
          navigated: true,
          method: "nodeId" as const,
          message: resolved.nodeId
            ? `Selected finding ${finding.id} on ${unit} for node ${resolved.nodeId}.`
            : `Selected finding ${finding.id} on ${unit}.`,
        };
      }

      const body = context.document.body;
      /*
       * The finding's offsets are reviewed-view offsets: detection reads the
       * accept-all text (`getReviewedText("Current")`), which omits text a tracked
       * revision marked for deletion. `Range.set` counts the raw view, which keeps
       * it, so a tracked deletion before the finding shifts the raw position by
       * its length — setting the reviewed offset directly highlighted the wrong
       * span, off by exactly that much (ADR-0144). The finding's own text is
       * relocated into the raw view exactly as the apply path relocates a change.
       */
      const views = await readBodyTextViews(context);

      const { start, end } = quotedSpan(views.fullText, finding) ?? { start: 0, end: -1 };
      if (end > views.fullText.length || end < start) {
        return {
          navigated: false,
          method: "unsupported" as const,
          message: `Finding ${finding.id} is outside the current document text.`,
        };
      }

      if (typeof body.getRange("Whole").set !== "function") {
        return {
          navigated: false,
          method: "unsupported" as const,
          message: "This Word host cannot narrow a body range to character offsets.",
        };
      }

      const expected = views.fullText.slice(start, end);
      /*
       * The reviewed offset is reconciled into the raw view before the search:
       * a tracked deletion before it shifts the raw position, and for a repeated
       * needle (`"`) searching from the unreconciled offset can select an
       * EARLIER live quote than the one the finding named.
       *
       * The reconciliation aligns the two views the host does agree on
       * (`getReviewedText("Current")` vs `body.text`) instead of asking
       * `getTrackedChanges` for the deleted runs: the accept-all view is the raw
       * view with those runs removed, so walking both in step and skipping the
       * extra raw characters reproduces the deleted length. The tracked-changes
       * route is kept as a fallback for hosts that do report the runs, but the
       * host does not for ToneForge's OOXML-authored revisions, which left that
       * route inert and let a repeated needle drift onto an earlier live quote.
       *
       * Occurrences that overlap a tracked deleted range are skipped — a deleted
       * occurrence is not live text, so highlighting it would select something
       * the user cannot see. Shared with the apply path (`word/revisionAdapter`)
       * so the two agree on which occurrence is live.
       */
      const deletedRanges = await readDeletedRanges(context);
      let rawStart = alignReviewedToRaw(views.fullText, views.rawText, start);
      if (rawStart === -1) {
        if (deletedRanges.length > 0) {
          rawStart = reviewedToRawOffset(start, deletedRanges);
        } else {
          return {
            navigated: false,
            method: "unsupported" as const,
            message: `Finding ${finding.id} cannot be aligned with the current document text.`,
          };
        }
      }
      if (rawStart > views.rawText.length) {
        return {
          navigated: false,
          method: "unsupported" as const,
          message: `Finding ${finding.id} is outside the current document text.`,
        };
      }
      let targetStart: number;
      let targetEnd: number;
      if (expected.length === 0) {
        targetStart = rawStart;
        targetEnd = rawStart;
      } else {
        const located = locateInRawView(views.rawText, expected, rawStart, deletedRanges);
        if (located === -1) {
          return {
            navigated: false,
            method: "unsupported" as const,
            message: `Finding ${finding.id} no longer matches the current document text.`,
          };
        }
        if (views.rawText.slice(located, located + expected.length) !== expected) {
          return {
            navigated: false,
            method: "unsupported" as const,
            message: `Finding ${finding.id} does not match the current document text at that position.`,
          };
        }
        targetStart = located;
        targetEnd = located + expected.length;
      }

      const range = (await selectVerifiedRange(
        context,
        body,
        views.rawText,
        targetStart,
        targetEnd,
      )) as NavigableRange | undefined;
      if (range === undefined) {
        return {
          navigated: false,
          method: "unsupported" as const,
          message: `Finding ${finding.id} could not be selected: Word did not select its exact text.`,
        };
      }
      if (typeof range.select !== "function") {
        return {
          navigated: false,
          method: "unsupported" as const,
          message: `This Word host cannot select a finding range.`,
        };
      }

      range.select();
      if (highlight && typeof range.highlight === "function") {
        range.highlight();
      }
      await context.sync();

      const resolved = resolveSourceRange(finding.nodeIds[0], undefined, targetStart, targetEnd);

      return {
        navigated: true,
        method: "offsets" as const,
        message: resolved.nodeId
          ? `Selected finding ${finding.id} at characters ${targetStart}–${targetEnd} for node ${resolved.nodeId}.`
          : `Selected finding ${finding.id} at characters ${targetStart}–${targetEnd}.`,
      };
    });

    return outcome;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn("Finding navigation failed", { findingId: finding.id, error: message });
    return {
      navigated: false,
      method: "unsupported",
      message: `Finding ${finding.id} could not be selected: ${message}`,
    };
  }
}

/**
 * The tracked deleted ranges in the body, for skipping dead occurrences.
 *
 * A tracked deletion leaves its text in `body.text` but not in the accept-all
 * view, so a reviewed-view offset can land on text the user cannot see. Reading
 * the deleted ranges lets the relocation skip those occurrences. A host without
 * `getTrackedChanges` (pre-WordApi 1.6) yields no ranges, and the relocation
 * falls back to the first occurrence at or after the offset.
 */
async function readDeletedRanges(
  context: Office.Context,
): Promise<Array<{ start: number; end: number }>> {
  const body = context.document.body as unknown as {
    getTrackedChanges?: () => {
      load?: (propertyNames: string | string[]) => unknown;
      items?: Array<{
        type?: string;
        load?: (propertyNames: string | string[]) => unknown;
        getRange?: () => { start?: number; end?: number; load?: (p: string | string[]) => unknown };
      }>;
    };
  };
  if (typeof body.getTrackedChanges !== "function") return [];
  try {
    const collection = body.getTrackedChanges();
    if (!collection || typeof collection.load !== "function") return [];
    collection.load("items");
    await context.sync();
    const items = Array.isArray(collection.items) ? collection.items : [];
    /*
     * Load `type` on each revision and `start`/`end` on each revision range in
     * one batch, then sync before reading either. Reading a proxy property
     * before its sync throws `PropertyNotLoaded` on a real host.
     */
    const pending: Array<{
      item: { type?: string };
      range: { start?: number; end?: number } | null;
    }> = [];
    items.forEach((item) => {
      if (!item) return;
      try {
        item.load?.("type");
        const range = typeof item.getRange === "function" ? item.getRange() : null;
        range?.load?.(["start", "end"]);
        pending.push({ item, range });
      } catch {
        // One unreadable revision costs that revision's offsets, not the read.
      }
    });
    if (pending.length > 0) await context.sync();
    const ranges: Array<{ start: number; end: number }> = [];
    pending.forEach(({ item, range }) => {
      try {
        if (item.type !== "Deleted" || range === null) return;
        if (
          typeof range.start === "number" &&
          typeof range.end === "number" &&
          range.start >= 0 &&
          range.end >= range.start
        ) {
          ranges.push({ start: range.start, end: range.end });
        }
      } catch {
        // One unreadable revision costs that revision's offsets, not the read.
      }
    });
    return ranges;
  } catch {
    // A host that refuses the read yields no ranges; relocation still works.
    return [];
  }
}

/**
 * Resolve a structural finding to the whole range of the element it names.
 *
 * `finding.target` is authoritative when present — a table, header, footer, or
 * section finding carries one. A paragraph, section, or table finding that
 * predates `target` is still resolvable, because for those units `range.start`
 * *is* the element index and `unit` says which collection to read it from.
 *
 * Loads and syncs each collection before indexing its items, so the proxy
 * objects are populated by the host before access.
 *
 * Returns null when the host does not expose the collection, the index is out of
 * range, or the element cannot produce a Range — so navigation degrades to a
 * stated refusal rather than a wrong highlight.
 */
async function resolveStructuralRange(
  context: Office.Context,
  finding: Finding,
): Promise<Office.Range | null> {
  const { unit, start } = finding.range;
  const target = finding.target;
  const body = context.document.body;
  const sectionAt = async (index: number): Promise<Office.Section | undefined> => {
    const sections = context.document.sections;
    sections?.load("items");
    await context.sync();
    return sections?.items[index];
  };

  switch (unit) {
    case "paragraph": {
      const paragraphs = body.paragraphs;
      paragraphs?.load("items");
      await context.sync();
      const index = target?.kind === "paragraph" ? target.index : start;
      const paragraph = paragraphs?.items[index];
      return paragraph?.getRange ? paragraph.getRange("Whole") : null;
    }
    case "table": {
      const tables = body.tables;
      tables?.load("items");
      await context.sync();
      const index = target?.kind === "table" ? target.index : start;
      const table = tables?.items[index];
      return table?.getRange ? table.getRange("Whole") : null;
    }
    case "section": {
      const index = target?.kind === "section" ? target.index : start;
      const section = await sectionAt(index);
      return section ? section.body.getRange("Whole") : null;
    }
    case "header":
    case "footer": {
      let sectionIndex = start;
      if (target !== undefined && (target.kind === "header" || target.kind === "footer")) {
        sectionIndex = target.sectionIndex;
      }
      const structuralPath =
        target !== undefined && "structuralPath" in target ? target.structuralPath : undefined;
      const slotMatch =
        /^body\/section\/\d+\/(?:header|footer)\/(Primary|FirstPage|EvenPages)$/.exec(
          structuralPath ?? "",
        );
      if (slotMatch?.[1] === undefined) {
        // The slot is part of the target path; without it the primary slot is a
        // guess that could navigate a FirstPage or EvenPages finding wrong.
        return null;
      }
      const section = await sectionAt(sectionIndex);
      if (section === undefined) return null;
      const slotType = slotMatch[1] as Office.HeaderFooterType;
      const slot = unit === "header" ? section.getHeader(slotType) : section.getFooter(slotType);
      if (!slot || typeof slot.getRange !== "function") return null;
      return slot.getRange("Whole");
    }
    default:
      return null;
  }
}
