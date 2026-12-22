/**
 * Shared contracts and finding factory for formatting peer consistency
 * (Batch 28 / W3.9). Split from `peerConsistency.ts` so every new source file
 * stays under the file-size cap.
 */
import { v4 as uuidv4 } from "uuid";
import type { Finding, FindingTarget, Range } from "../core/domain/Finding";
import type { FormattingParagraph, TableSnapshot } from "./formattingSnapshot";

/** The finding categories this rule emits, one per peer kind. */
export const PEER_CONSISTENCY_CATEGORIES = {
  paragraph: "formatting.variant.paragraph",
  heading: "formatting.variant.heading",
  caption: "formatting.variant.caption",
  table: "formatting.variant.table",
} as const;
export type PeerConsistencyKind = keyof typeof PEER_CONSISTENCY_CATEGORIES;

/** Why inline/note-level formatting is not compared. */
export const PEER_EXCLUDED_REASON = "no run-level or note scope in the snapshot";

/** The structural capability booleans this rule needs (structurally typed). */
export interface FormattingPeerCapabilities {
  readonly supportsStyles?: boolean;
  readonly supportsParagraphFormat?: boolean;
  readonly supportsListLevel?: boolean;
}

export const MIN_PEERS = 3;
export const PROFILE_PREFIX = "formatting.peerConsistency";
export const CORRECTION_REASON =
  "Peer consistency is a uniformity signal; this check reports it without rewriting the paragraph.";

export type CaptionRole = "figure" | "table" | "chart" | "plate" | "caption";
export type ScalarValue = string | number | boolean;

export interface PeerMember<T> {
  readonly value: ScalarValue;
  readonly item: T;
}

export interface PeerClass {
  readonly kind: Exclude<PeerConsistencyKind, "table">;
  readonly key: string;
  readonly role: CaptionRole;
  readonly members: FormattingParagraph[];
}

export function scalarForm(value: ScalarValue): string {
  return typeof value === "string" ? value : String(value);
}

export function displayScalar(value: ScalarValue): string {
  return typeof value === "string" ? `"${value}"` : String(value);
}

/** The strict dominant form, or `null` when the class is uniform or tied. */
export function dominantForm<T>(members: readonly PeerMember<T>[]): string | null {
  const counts = new Map<string, number>();
  members.forEach((member) => {
    const form = scalarForm(member.value);
    counts.set(form, (counts.get(form) ?? 0) + 1);
  });
  if (counts.size < 2) return null;
  const ordered = [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
  );
  const top = ordered[0];
  const second = ordered[1];
  if (top === undefined || second === undefined || top[1] === second[1]) return null;
  return top[0];
}

export function paragraphRange(paragraph: FormattingParagraph): Range {
  return { start: paragraph.index, end: paragraph.index + 1, unit: "paragraph" };
}

export function paragraphTarget(paragraph: FormattingParagraph): FindingTarget {
  return {
    kind: "paragraph",
    index: paragraph.index,
    ...(paragraph.nodeId === undefined ? {} : { nodeId: paragraph.nodeId }),
    ...(paragraph.sourcePath === undefined ? {} : { structuralPath: paragraph.sourcePath }),
  };
}

export function tableRange(table: TableSnapshot): Range {
  return { start: table.index, end: table.index + 1, unit: "table" };
}

export function tableTarget(table: TableSnapshot): FindingTarget {
  return {
    kind: "table",
    index: table.index,
    ...(table.nodeId === undefined ? {} : { nodeId: table.nodeId }),
    ...(table.sourcePath === undefined ? {} : { structuralPath: table.sourcePath }),
  };
}

export function makePeerFinding(params: {
  readonly category: string;
  readonly range: Range;
  readonly target: FindingTarget;
  readonly message: string;
  readonly evidence: string;
  readonly nodeIds: readonly string[];
  readonly profileSuffix: string;
  readonly expected: string;
  readonly expectedValue: ScalarValue;
  readonly actualValue: ScalarValue;
}): Finding {
  const profilePath = `${PROFILE_PREFIX}.${params.profileSuffix}`;
  const actualText = String(params.actualValue);
  return {
    id: uuidv4(),
    kind: "formatting",
    category: params.category,
    range: params.range,
    target: params.target,
    message: params.message,
    severity: "warning",
    evidence: params.evidence.slice(0, 40),
    confidence: 1,
    ruleId: params.category,
    nodeIds: [...params.nodeIds],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: actualText,
    expected: params.expected,
    deterministic: {
      profilePath,
      expected: params.expectedValue,
      actual: params.actualValue,
      occurrenceGroupKey: `${profilePath}|${params.expected}`,
      classification: "internal_inconsistency",
      correctionAvailable: false,
      correctionReason: CORRECTION_REASON,
    },
  };
}
