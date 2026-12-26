/**
 * Variant family adapter contract and round-trip test helper (Batch 18 / R §5.1.4).
 *
 * An adapter describes one Style family: how its scanner finds forms, what the
 * resolved policy expects, how an occurrence renders to another form, and
 * whether that render is always exact. No adapter is registered in this batch;
 * Batch 20 adds the first family.
 */
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { droppedLiterals, keptTextReason } from "../../shared/utils/preservation";
import type {
  ProfilePatch,
  VariantFamily,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantScanner,
} from "./types";

/** Document-derived rendering conventions a family may need beyond one occurrence. */
export interface VariantRenderContext {
  /** Spacing observed on the document's dominant percentage-symbol form. */
  readonly percentSpacing?: "spaced" | "unspaced" | undefined;
}

export interface VariantFamilyAdapter {
  readonly family: VariantFamily;
  readonly scanner: VariantScanner;
  /**
   * The explicit profile expectation for one group. `groupKey` lets a family
   * whose groups have different policy fields (typography) answer per group;
   * older families ignore it.
   */
  profileExpectation(policy: ResolvedPolicy, groupKey?: string): VariantProfileExpectation;
  render(
    occurrence: VariantOccurrence,
    targetFormId: string,
    context?: VariantRenderContext,
  ): { text: string; exact: true } | { manual: string };
  /**
   * Optional document-derived render context for this family. Resolutions use
   * it so a rendered target follows the document convention it cannot infer
   * from one occurrence (e.g. percentage-symbol spacing).
   */
  renderContext?(occurrences: readonly VariantOccurrence[]): VariantRenderContext | undefined;
  /** True only when render is a lossless token substitution for the family. */
  readonly exactRender: boolean;
  /**
   * Per-group exactness override for families whose renderer is lossless for
   * some groups only (typography). Defaults to `exactRender` when absent.
   */
  exactRenderForGroup?(groupKey: string): boolean;
  /** Optional human-facing form label; defaults to the form id. */
  formLabel?(formId: string, groupKey?: string): string;
  /** Optional human-facing group label; defaults to the group key. */
  groupLabel?(groupKey: string): string;
  /** Optional configured exception surfaces for this family. */
  configuredExceptions?(policy: ResolvedPolicy): readonly string[];
  /** Optional canonical StyleProfile patch for profile adoption (Batch 26). */
  profilePatch?(formId: string, groupKey?: string): ProfilePatch | null;
}

export interface VariantRoundTripSample {
  /** The node text the occurrence offsets refer to. */
  readonly text: string;
  readonly occurrence: VariantOccurrence;
  readonly targetFormId: string;
  /** When true, the adapter is expected to return a manual result. */
  readonly expectManual?: boolean;
}

/** Whether the adapter asserts its renderer is lossless for one group. */
export function rendersGroupExactly(adapter: VariantFamilyAdapter, groupKey: string): boolean {
  return adapter.exactRenderForGroup?.(groupKey) ?? adapter.exactRender;
}

/** Render one occurrence, by hand when apply would refuse what the change removes. */
export function renderOccurrence(
  adapter: VariantFamilyAdapter,
  occurrence: VariantOccurrence,
  targetFormId: string,
  context?: VariantRenderContext,
): ReturnType<VariantFamilyAdapter["render"]> {
  const rendered = adapter.render(occurrence, targetFormId, context);
  if ("manual" in rendered) return rendered;
  const dropped = droppedLiterals(occurrence.text, rendered.text);
  return dropped.length === 0 ? rendered : { manual: keptTextReason(dropped) };
}

/**
 * Check that rendering a sample to a target form scans back as exactly one
 * occurrence of that form at the replaced offset, with outside text unchanged.
 * Returns human-readable failures; an empty array means every sample passed.
 */
export function roundTripCheck(
  adapter: VariantFamilyAdapter,
  samples: readonly VariantRoundTripSample[],
): string[] {
  const problems: string[] = [];
  samples.forEach((sample, index) => {
    const result = adapter.render(sample.occurrence, sample.targetFormId);
    if (sample.expectManual === true) {
      if ("exact" in result) {
        problems.push(`sample ${index}: expected a manual render, received an exact render`);
      }
      return;
    }
    if ("manual" in result) {
      problems.push(`sample ${index}: rendered manually (${result.manual})`);
      return;
    }
    const start = sample.occurrence.nodeStart;
    const end = sample.occurrence.nodeEnd;
    const nextText = `${sample.text.slice(0, start)}${result.text}${sample.text.slice(end)}`;
    const matches: { groupKey: string; formId: string; start: number; end: number }[] = [];
    adapter.scanner.scan(nextText, (groupKey, formId, hitStart, hitEnd) => {
      matches.push({ groupKey, formId, start: hitStart, end: hitEnd });
    });
    const expectedEnd = start + result.text.length;
    const samePlace = matches.filter(
      (hit) =>
        hit.start === start &&
        hit.end === expectedEnd &&
        hit.formId === sample.targetFormId &&
        hit.groupKey === sample.occurrence.groupKey,
    );
    if (samePlace.length !== 1) {
      problems.push(
        `sample ${index}: expected one ${sample.targetFormId} occurrence at ${start}-${expectedEnd}, found ${samePlace.length}`,
      );
    }
  });
  return problems;
}
