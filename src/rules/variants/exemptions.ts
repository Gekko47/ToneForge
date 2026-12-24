/**
 * Exemptions for variant occurrences (Batch 18 / R:B2.1 step 3).
 *
 * Quoted text, URLs, emails, code-like spans, proper-name adjacency, configured
 * exceptions and protected nodes are excluded from dominance and never become
 * findings. Ranges are built once per node and merged so an overlap test is a
 * binary search, never a nested loop.
 */
import { detectQuotedRanges } from "../protection";
import type { ExemptionReason } from "./types";

export interface ExemptionRange {
  readonly start: number;
  readonly end: number;
  readonly reason: ExemptionReason;
}

export interface NodeExemptionIndex {
  readonly ranges: readonly ExemptionRange[];
}

interface RangeCandidate extends ExemptionRange {
  readonly priority: number;
}

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/giu;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu;
const CODE_PATTERN = /`[^`\n]+`/gu;

/** Lower rank wins when two exemption masks overlap. */
const REASON_PRIORITY: Readonly<Record<ExemptionReason, number>> = {
  protected: 0,
  configuredException: 1,
  quoted: 2,
  url: 3,
  email: 4,
  code: 5,
  properName: 6,
};

function addPatternRanges(
  text: string,
  pattern: RegExp,
  reason: ExemptionReason,
  output: RangeCandidate[],
): void {
  [...text.matchAll(pattern)].forEach((match) => {
    const start = match.index;
    const end = start === undefined ? undefined : start + match[0].length;
    if (start === undefined || end === undefined || end <= start) return;
    output.push({ start, end, reason, priority: REASON_PRIORITY[reason] });
  });
}

function addQuotedRanges(text: string, output: RangeCandidate[]): void {
  detectQuotedRanges(text).forEach((finding) => {
    const { startOffset, endOffset } = finding;
    if (startOffset === undefined || endOffset === undefined || endOffset <= startOffset) return;
    output.push({
      start: startOffset,
      end: endOffset,
      reason: "quoted",
      priority: REASON_PRIORITY.quoted,
    });
  });
}

function mergeRanges(candidates: readonly RangeCandidate[]): ExemptionRange[] {
  const sorted = [...candidates].sort(
    (left, right) =>
      left.start - right.start || left.priority - right.priority || right.end - left.end,
  );
  const merged: ExemptionRange[] = [];
  let current: RangeCandidate | null = null;
  const flush = (): void => {
    if (current !== null) {
      merged.push({ start: current.start, end: current.end, reason: current.reason });
      current = null;
    }
  };
  for (const candidate of sorted) {
    if (current === null) {
      current = { ...candidate };
      continue;
    }
    if (candidate.start < current.end) {
      const priority = Math.min(current.priority, candidate.priority);
      const reason: ExemptionReason =
        priority === current.priority ? current.reason : candidate.reason;
      current = {
        start: current.start,
        end: Math.max(current.end, candidate.end),
        reason,
        priority,
      };
      continue;
    }
    flush();
    current = { ...candidate };
  }
  flush();
  return merged;
}

/** Build the merged, sorted mask ranges for one node's text. */
export function buildNodeExemptionIndex(text: string): NodeExemptionIndex {
  const candidates: RangeCandidate[] = [];
  addQuotedRanges(text, candidates);
  addPatternRanges(text, URL_PATTERN, "url", candidates);
  addPatternRanges(text, EMAIL_PATTERN, "email", candidates);
  addPatternRanges(text, CODE_PATTERN, "code", candidates);
  return { ranges: mergeRanges(candidates) };
}

/** Binary search for the one merged range overlapping [start, end). */
function overlappingReason(
  ranges: readonly ExemptionRange[],
  start: number,
  end: number,
): ExemptionReason | undefined {
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const candidate = ranges[middle];
    if (candidate !== undefined && candidate.start < end) low = middle + 1;
    else high = middle;
  }
  const candidate = ranges[low - 1];
  if (candidate !== undefined && candidate.end > start && candidate.start < end) {
    return candidate.reason;
  }
  return undefined;
}

const ORG_SUFFIX =
  /^(?:ltd|limited|llp|llc|inc|incorporated|plc|corp|corporation|co|company|pty|pte|gmbh|ag|sa|sas|sarl|bv|nv|ab|oy|oyj|spa|srl|kk|lp|se)\.?$/iu;

/**
 * A capitalised run starting at `start` whose words are all capitalised and
 * which reaches an organisation suffix before punctuation or lowercase text.
 */
function isOrganisationRun(text: string, start: number): boolean {
  let index = start;
  while (index < text.length) {
    const word = /^[\p{L}\p{M}'’-]+\.?/u.exec(text.slice(index));
    if (word === null) return false;
    if (ORG_SUFFIX.test(word[0])) return true;
    index += word[0].length;
    const gap = /^[ \t\u00a0\u202f]+/u.exec(text.slice(index));
    if (gap === null) return false;
    index += gap[0].length;
    if (!/^\p{Lu}/u.test(text.slice(index))) return false;
  }
  return false;
}

/**
 * A capitalised token not at the start of a sentence is treated as a proper
 * name; a sentence-initial capitalised organisation run (`Color Matters Ltd`)
 * is exempt too.
 */
function isProperNameContext(text: string, start: number, end: number): boolean {
  const hit = text.slice(start, end);
  if (!/^\p{Lu}/u.test(hit)) return false;
  let index = start - 1;
  while (index >= 0 && /[ \t]/u.test(text[index] ?? "")) index -= 1;
  if (index >= 0 && !/[.!?\n\r]/u.test(text[index] ?? "")) return true;
  return isOrganisationRun(text, start);
}

export interface ExemptionQuery {
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly hitText: string;
  readonly index: NodeExemptionIndex;
  readonly configuredExceptions?: ReadonlySet<string>;
  readonly protectedNode?: boolean;
  /**
   * Number, date and currency forms are never proper names; their family skips
   * the capitalised-mid-sentence heuristic (quotes, code and URLs still apply).
   */
  readonly skipProperNameCheck?: boolean;
  /**
   * Quote glyphs are the occurrence a quote family counts, so the quoted-text
   * range that starts or ends with them must not exempt the glyph itself.
   */
  readonly skipQuotedExemption?: boolean;
  /**
   * URL/DOI presentation families compare a URL form itself, so the URL mask
   * that covers the occurrence must not exempt it (Batch 29).
   */
  readonly skipUrlExemption?: boolean;
}

/** The exemption reason for one occurrence, or `undefined` when it counts. */
export function findExemptionReason(query: ExemptionQuery): ExemptionReason | undefined {
  if (query.protectedNode === true) return "protected";
  if (query.configuredExceptions?.has(query.hitText.trim().toLowerCase()) === true) {
    return "configuredException";
  }
  const masked = overlappingReason(query.index.ranges, query.start, query.end);
  if (masked !== undefined) {
    const waived =
      (query.skipQuotedExemption === true && masked === "quoted") ||
      (query.skipUrlExemption === true && masked === "url");
    if (!waived) return masked;
  }
  if (query.skipProperNameCheck === true) return undefined;
  return isProperNameContext(query.text, query.start, query.end) ? "properName" : undefined;
}

/** A case-insensitive configured exception set; empty input yields an empty set. */
export function configuredExceptionSet(values: readonly string[] | undefined): ReadonlySet<string> {
  const set = new Set<string>();
  (values ?? []).forEach((value) => {
    const normalized = value.trim().toLowerCase();
    if (normalized.length > 0) set.add(normalized);
  });
  return set;
}
