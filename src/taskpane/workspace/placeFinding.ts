import { FindingSchema, type Finding } from "../../core/domain/Finding";

/** What Word needs to find words by their place in the document as the pane last read it. */
export function placeFinding(
  category: string,
  message: string,
  place: { text: string; nodeId: string; start: number; end: number },
): Finding {
  return FindingSchema.parse({
    id: crypto.randomUUID(),
    kind: "semantic",
    category,
    range: { start: place.start, end: place.end, unit: "character" },
    message,
    severity: "info",
    evidence: place.text,
    ruleId: category.replace(".", ":"),
    actionable: false,
    advisoryReason: "Only the author can judge this.",
    nodeIds: [place.nodeId],
    source: "deterministic",
    actual: place.text,
  });
}
