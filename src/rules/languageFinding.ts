/** What every language-convention rule is built from: a finding, and a measured gap. */

import { v4 as uuidv4 } from "uuid";
import type { Finding, Range, Severity } from "../core/domain/Finding";

/** A gap measured between two offsets. */
export interface MeasuredGap {
  /** The offset just after the preceding digit. */
  readonly start: number;
  /** The offset of the marker that follows the gap. */
  readonly end: number;
}

/**
 * Every place a digit run is followed by an optional gap and then a marker.
 *
 * Scanned by walking back from the marker rather than matched with a lookaround,
 * and that is deliberate. A pattern like `(?<=\d)(?<gap>[ \t]*)(?=[A-Za-z])` is
 * *zero-width* whenever the gap is empty — the whole match consumes nothing —
 * and a zero-width match is exactly the case where the captured group is least
 * dependable. All three spacing rules need the gap, so the marker is located by
 * a pattern that always consumes something and the gap is measured from it.
 */
export function gapsBefore(
  text: string,
  marker: RegExp,
  /** What may legitimately precede the gap. */
  precededBy: RegExp = /\d/u,
): MeasuredGap[] {
  const gaps: MeasuredGap[] = [];
  [...text.matchAll(marker)].forEach((match) => {
    const markerStart = match.index;
    if (markerStart === undefined) return;
    let start = markerStart;
    while (start > 0 && /[ \t]/.test(text[start - 1] ?? "")) start -= 1;
    // A gap only counts as *spacing* when something meaningful precedes it.
    // Without this the space in "the NHS responded" would be reported as a
    // unit needing one. The predecessor is a parameter because a currency gap
    // follows a symbol, not a digit — a default of digit-only silently made
    // the currency rule unreachable.
    if (start === 0 || !precededBy.test(text[start - 1] ?? "")) return;
    gaps.push({ start, end: markerStart });
  });
  return gaps;
}

/**
 * Build a finding.
 *
 * `deterministic` carries the provenance spec §12 requires: which profile field
 * produced the finding, what was found, what was expected, and — critically —
 * whether a correction is actually available. A rule that finds a deviation it
 * cannot fix must say so, or the review UI offers an "Approve" for something
 * Apply will refuse.
 *
 * `safeBatchKey` is set only where every occurrence carrying the same key wants
 * the same correction. Spec §13 permits batch approval on that basis and no
 * other, so a key left off is a group that must be approved one at a time.
 *
 * `occurrenceGroupKey` is the batch key when there is one, and the profile path
 * and expected value otherwise. Grouping on the category alone would put
 * `01/02/2026` and an ambiguous currency figure in one bucket, and the group's
 * `expected` values would then differ — so the group would refuse batch approval
 * for the wrong reason, and the UI would show a mixed bucket under one heading.
 */
export function makeFinding(params: {
  category: string;
  ruleId: string;
  profilePath: string;
  range: Range;
  message: string;
  severity: Severity;
  actual: string;
  expected: string;
  correctionAvailable: boolean;
  safeBatchKey?: string;
  /**
   * Why no correction is offered, when `correctionAvailable` is false (C3, G4).
   *
   * A reported-only finding that says nothing about *why* reads as a tool that
   * gave up. The reason names the true cause — the register shift, the absent
   * mapping, the field-order guess — rather than a host limitation, which is a
   * different fact about a different thing.
   */
  correctionReason?: string;
}): Finding {
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: params.category,
    range: params.range,
    message: params.message,
    severity: params.severity,
    evidence: params.actual,
    confidence: 1,
    ruleId: params.ruleId,
    nodeIds: [],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: params.actual,
    expected: params.expected,
    precondition: { kind: "text", expectedText: params.actual },
    deterministic: {
      profilePath: params.profilePath,
      actual: params.actual,
      expected: params.expected,
      occurrenceGroupKey: params.safeBatchKey ?? `${params.profilePath}|${params.expected}`,
      correctionAvailable: params.correctionAvailable,
      ...(params.correctionReason === undefined
        ? {}
        : { correctionReason: params.correctionReason }),
      ...(params.safeBatchKey === undefined ? {} : { safeBatchKey: params.safeBatchKey }),
    },
  };
}
