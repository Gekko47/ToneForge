/**
 * Shared occurrence-finding writer for the Style variant rules (Batch 20).
 *
 * The carrier is the existing `Finding` contract: one occurrence, absolute
 * document offsets, the variant `groupKey`, an explicit classification and a
 * truthful correction statement. Exact-render proposals are carried in
 * `expected`; every variant occurrence finding is report-only at this stage
 * until the group decision card turns a choice into a resolution.
 */
import { v4 as uuidv4 } from "uuid";
import type { DeterministicClassification, Finding, Range } from "../../core/domain/Finding";
import { READ_ONLY_PARAGRAPH_REASON } from "../protection";
import { decideGroup } from "./decide";
import type { VariantGroupTally } from "./tally";
import type { VariantOccurrence } from "./types";

export interface VariantFindingSpec {
  readonly ruleId: string;
  readonly category: string;
  readonly profilePath: string;
  readonly classification: DeterministicClassification;
  readonly message: string;
  /** Evidence text; defaults to the occurrence's own slice. */
  readonly evidence?: string;
  /** A proposed replacement when the family adapter renders one exactly. */
  readonly expected?: string;
  /** Safe batch key for an exact-render low-risk occurrence (Batch 23). */
  readonly safeBatchKey?: string;
  readonly correctionReason: string;
}

/** Build one deterministic occurrence finding from a tallied variant occurrence. */
export function makeVariantFinding(
  occurrence: VariantOccurrence,
  spec: VariantFindingSpec,
): Finding {
  const range: Range = {
    start: occurrence.documentStart,
    end: occurrence.documentEnd,
    unit: "character",
  };
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: spec.category,
    range,
    message: spec.message,
    severity: "warning",
    evidence: spec.evidence ?? occurrence.text,
    confidence: 1,
    ruleId: spec.ruleId,
    nodeIds: [occurrence.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: occurrence.text,
    ...(spec.expected === undefined ? {} : { expected: spec.expected }),
    precondition: { kind: "text", expectedText: occurrence.text },
    deterministic: {
      profilePath: spec.profilePath,
      actual: occurrence.text,
      ...(spec.expected === undefined ? {} : { expected: spec.expected }),
      occurrenceGroupKey: `${spec.ruleId}|${occurrence.family}|${occurrence.groupKey}`,
      groupKey: occurrence.groupKey,
      classification: spec.classification,
      ...(spec.safeBatchKey === undefined || occurrence.readOnly === true
        ? {}
        : { safeBatchKey: spec.safeBatchKey }),
      correctionAvailable: false,
      correctionReason:
        occurrence.readOnly === true ? READ_ONLY_PARAGRAPH_REASON : spec.correctionReason,
    },
  };
}

/** The strict dominant form and the occurrences that differ from it. */
export function minorityOccurrences(group: VariantGroupTally): {
  readonly dominant: string | null;
  readonly occurrences: readonly VariantOccurrence[];
} {
  const decision = decideGroup({
    forms: group.forms,
    profileExpectation: { mode: "silent" },
  });
  if (decision.dominant === null) return { dominant: null, occurrences: [] };
  const dominant = decision.dominant;
  return {
    dominant,
    occurrences: group.occurrences.filter((occurrence) => occurrence.formId !== dominant),
  };
}
