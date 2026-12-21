/**
 * Navigation target for one variant occurrence (Batch 23).
 *
 * The shared locator takes a `Finding`; the group decision card has the
 * occurrence's exact range and node, so this builds a minimal schema-valid
 * finding only for navigation. It never becomes a plan or a change.
 */
import { FindingSchema, type Finding } from "../../core/domain/Finding";
import type { VariantOccurrence } from "../../rules/variants";

export function occurrenceTargetFinding(occurrence: VariantOccurrence): Finding {
  return FindingSchema.parse({
    id: "00000000-0000-4000-8000-000000000023",
    kind: "deterministic",
    category: "language.variant.target",
    range: {
      start: occurrence.documentStart,
      end: occurrence.documentEnd,
      unit: "character",
    },
    message: "Style occurrence",
    severity: "info",
    evidence: occurrence.text,
    confidence: 1,
    nodeIds: [occurrence.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: occurrence.text,
  });
}
