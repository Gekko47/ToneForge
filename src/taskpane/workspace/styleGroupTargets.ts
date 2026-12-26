/**
 * Navigation target for one variant occurrence (Batch 23).
 *
 * The shared locator takes a `Finding`; the group decision card has the
 * occurrence's exact range and node, so this builds a minimal schema-valid
 * finding only for navigation. It never becomes a plan or a change.
 */
import { v4 as uuidv4 } from "uuid";
import { FindingSchema, type Finding } from "../../core/domain/Finding";
import type { VariantOccurrence } from "../../rules/variants";

export function occurrenceTargetFinding(occurrence: VariantOccurrence): Finding {
  return FindingSchema.parse({
    // Unique per passage: the navigation guard ignores a repeated identity.
    id: uuidv4(),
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
