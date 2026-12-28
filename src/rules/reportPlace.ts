/** What the report-only checks share: the text they may read, and how they report a place in it. */
import { v4 as uuidv4 } from "uuid";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { DeterministicClassification, Finding } from "../core/domain/Finding";
import { excludedFromConsistency, quotationsByNode } from "./protection";

export interface ReadableText {
  readonly node: DocumentNode;
  readonly text: string;
  /** Whether any of a span lies inside quotation marks. */
  readonly quoted: (start: number, end: number) => boolean;
}

/** Every paragraph a check may read, in document order. */
export function readableText(nodes: readonly DocumentNode[]): ReadableText[] {
  const quotations = quotationsByNode(nodes);
  return nodes.flatMap((node) => {
    const text = node.text ?? "";
    if (text.trim() === "" || excludedFromConsistency(node)) return [];
    const spans = quotations.get(node)?.spans ?? [];
    const quoted = (start: number, end: number): boolean =>
      spans.some((span) => start < span.end && span.start < end);
    return [{ node, text, quoted }];
  });
}

export type ReportedPlace = Finding & { readonly kind: "deterministic" };

export interface PlaceReport {
  readonly ruleId: string;
  readonly category: string;
  readonly node: DocumentNode;
  readonly start: number;
  readonly end: number;
  readonly message: string;
  readonly classification: DeterministicClassification;
  readonly correctionReason: string;
  /** Tells findings on the same words apart. */
  readonly group: string;
}

/** A finding on exact words that ToneForge will not change, or null where they cannot be placed. */
export function reportPlace(report: PlaceReport): ReportedPlace | null {
  const { node, start, end, ruleId, category } = report;
  const from = node.sourceRange?.startOffset;
  const words = (node.text ?? "").slice(start, end);
  if (from === undefined || words === "") return null;
  return {
    id: uuidv4(),
    kind: "deterministic",
    category,
    range: { start: from + start, end: from + end, unit: "character" },
    message: report.message,
    severity: "warning",
    evidence: words,
    confidence: 1,
    ruleId,
    nodeIds: [node.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: words,
    deterministic: {
      profilePath: category,
      occurrenceGroupKey: `${ruleId}|${report.group}`,
      classification: report.classification,
      correctionAvailable: false,
      correctionReason: report.correctionReason,
    },
  };
}
