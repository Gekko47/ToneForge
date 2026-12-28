/**
 * Finding and coverage builders for W3.11 internal reference integrity
 * (Batch 31 / D7).
 *
 * Split from `internalReferences.ts` so every new source file stays under the
 * size target. Pure helpers only: no Office, AI, UI or analysis import.
 */
import { v4 as uuidv4 } from "uuid";
import type { DeterministicClassification, Finding } from "../../core/domain/Finding";
import {
  KIND_NOUNS,
  numericParts,
  type ReferenceLabel,
  type TargetKind,
  type TargetSpec,
} from "./referencePatterns";

export type InternalReferenceFinding = Finding & { readonly kind: "deterministic" };

export const INTERNAL_REFERENCE_RULE_ID = "integrity/internalReferences";
export const INTERNAL_REFERENCE_CATEGORY = "integrity.reference";
export const INTERNAL_REFERENCE_CORRECTION_REASON =
  "Internal references are report-only; check the target or renumber in Word.";

export interface TargetRecord extends TargetSpec {
  /** Counts appendices passed, because numbering may begin again in each. */
  readonly part: number;
  readonly nodeId: string;
  readonly documentStart: number;
  readonly documentEnd: number;
}

export interface ReferenceRecord {
  readonly targetKind: TargetKind;
  readonly wordLabel: string;
  readonly labels: readonly ReferenceLabel[];
  readonly nodeId: string;
  readonly documentStart: number;
  readonly documentEnd: number;
  readonly evidence: string;
}

/** The numbers Word shows automatically, as something a reference can point at. */
export interface AutomaticTargets {
  readonly labels: Set<string>;
  /** The highest first part, such as 7 when the last section is 7.4. */
  highest: number;
  /** Numbers typed at the start of body paragraphs. */
  readonly typed: Set<string>;
}

export interface InternalReferenceCoverage {
  readonly supportedNodes: number;
  readonly exemptProtectedNodes: number;
  readonly exemptQuotedOccurrences: number;
  readonly exemptExternalReferences: number;
  readonly typedTargets: number;
  readonly references: number;
  readonly unsupported: {
    readonly missingSourceRangeNodes: number;
    readonly autoNumberedTargetNodes: number;
    readonly fieldNodes: number;
  };
  readonly excluded: readonly {
    readonly nodeType: string;
    readonly count: number;
    readonly reason: string;
  }[];
  readonly notes: readonly string[];
}

export interface InternalReferenceScanResult {
  readonly findings: readonly InternalReferenceFinding[];
  readonly coverage: InternalReferenceCoverage;
}

export interface TargetIndex {
  readonly sorted: readonly TargetRecord[];
  readonly unique: readonly TargetRecord[];
  readonly duplicates: readonly TargetRecord[];
  readonly byKind: ReadonlyMap<TargetKind, Map<string, TargetRecord>>;
}

const KIND_LABELS: Readonly<Record<TargetKind, string>> = {
  heading: "Heading",
  appendix: "Appendix",
  schedule: "Schedule",
  figure: "Figure",
  table: "Table",
  chart: "Chart",
  plate: "Plate",
};

export function makeFinding(input: {
  readonly nodeId: string;
  readonly start: number;
  readonly end: number;
  readonly message: string;
  readonly evidence: string;
  readonly classification: DeterministicClassification;
  readonly explanation?: string;
  readonly occurrenceKey: string;
}): InternalReferenceFinding {
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: INTERNAL_REFERENCE_CATEGORY,
    range: { start: input.start, end: input.end, unit: "character" },
    message: input.message,
    severity: "warning",
    evidence: input.evidence.slice(0, 120),
    confidence: 1,
    ruleId: INTERNAL_REFERENCE_RULE_ID,
    nodeIds: [input.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: input.evidence,
    ...(input.explanation === undefined ? {} : { explanation: input.explanation }),
    deterministic: {
      profilePath: INTERNAL_REFERENCE_CATEGORY,
      occurrenceGroupKey: `${INTERNAL_REFERENCE_RULE_ID}|${input.occurrenceKey}`,
      classification: input.classification,
      correctionAvailable: false,
      correctionReason: INTERNAL_REFERENCE_CORRECTION_REASON,
    },
  };
}

export function indexTargets(targets: readonly TargetRecord[]): TargetIndex {
  const sorted = [...targets].sort(
    (left, right) =>
      left.documentStart - right.documentStart ||
      left.documentEnd - right.documentEnd ||
      left.nodeId.localeCompare(right.nodeId),
  );
  const byKind = new Map<TargetKind, Map<string, TargetRecord>>();
  const unique: TargetRecord[] = [];
  const duplicates: TargetRecord[] = [];
  const seen = new Set<string>();
  sorted.forEach((target) => {
    let byKey = byKind.get(target.kind);
    if (byKey === undefined) {
      byKey = new Map();
      byKind.set(target.kind, byKey);
    }
    const key = `${target.part}\u0000${target.kind}\u0000${target.key}`;
    if (seen.has(key)) {
      duplicates.push(target);
      return;
    }
    seen.add(key);
    unique.push(target);
    if (!byKey.has(target.key)) byKey.set(target.key, target);
  });
  return { sorted, unique, duplicates, byKind };
}

export function duplicateFindings(duplicates: readonly TargetRecord[]): InternalReferenceFinding[] {
  return duplicates.map((target) =>
    makeFinding({
      nodeId: target.nodeId,
      start: target.documentStart,
      end: target.documentEnd,
      message: targetMessage(target.kind, target.display),
      evidence: target.display,
      classification: "internal_inconsistency",
      occurrenceKey: `duplicate:${target.kind}:${target.key}`,
    }),
  );
}

const MOST_SKIPPED = 6;
const MANY = 5;

export function gapFindings(unique: readonly TargetRecord[]): InternalReferenceFinding[] {
  const findings: InternalReferenceFinding[] = [];
  const sequences = new Map<string, TargetRecord[]>();
  unique.forEach((target) => {
    const parts = numericParts(target.display);
    if (parts === null) return;
    const key = `${target.kind}\u0000${parts.prefix}\u0000${target.part}`;
    const existing = sequences.get(key);
    if (existing === undefined) sequences.set(key, [target]);
    else existing.push(target);
  });
  sequences.forEach((records, key) => {
    const sorted = [...records].sort(
      (left, right) =>
        (numericParts(left.display)?.value ?? 0) - (numericParts(right.display)?.value ?? 0),
    );
    sorted.forEach((current, index) => {
      if (index === 0) return;
      const previous = sorted[index - 1];
      if (previous === undefined) return;
      const prevParts = numericParts(previous.display);
      const currentParts = numericParts(current.display);
      if (prevParts === null || currentParts === null) return;
      const step = currentParts.value - prevParts.value;
      // A long gap is another scheme, such as a year or a code, and not a slip.
      if (step <= 1 || step > MOST_SKIPPED) return;
      const missingFrom = prevParts.value + 1;
      const missingTo = currentParts.value - 1;
      const prefix = prevParts.prefix;
      const missing =
        missingFrom === missingTo
          ? `${prefix}${missingFrom}`
          : `${prefix}${missingFrom}\u2013${prefix}${missingTo}`;
      findings.push(
        makeFinding({
          nodeId: current.nodeId,
          start: current.documentStart,
          end: current.documentEnd,
          message: `${KIND_LABELS[current.kind]} numbering skips ${missing} after ${previous.display}.`,
          evidence: current.display,
          classification: "possible_inconsistency",
          occurrenceKey: `gap:${key}:${missing}`,
        }),
      );
    });
  });
  return findings;
}

/**
 * Whether the report's own numbering is poor evidence that this number is missing.
 *
 * "Clause" nearly always names the contract, a number far above the report's own belongs
 * to another document, and a paragraph or a lettered heading can only be missed from a
 * report that numbers its paragraphs or letters its headings.
 */
function cannotTell(
  reference: ReferenceRecord,
  key: string,
  targets: ReadonlyMap<string, TargetRecord>,
  automatic: AutomaticTargets,
): boolean {
  const first = Number.parseInt(key, 10);
  const own = [...targets.keys(), ...automatic.typed].filter((label) => /^\d/u.test(label));
  if (Number.isNaN(first)) {
    return automatic.labels.size > 0 || ![...targets.keys()].some((label) => /\p{L}/u.test(label));
  }
  if (own.length === 0 && automatic.labels.size === 0) return true;
  if (reference.wordLabel === "Clause") return true;
  if (automatic.labels.size > 0) {
    if (first > automatic.highest + (key.includes(".") ? 0 : 5)) return true;
  }
  const highest = Math.max(automatic.highest, ...own.map((label) => Number.parseInt(label, 10)));
  return first > highest + 5;
}

export function missingFindings(
  references: readonly ReferenceRecord[],
  byKind: ReadonlyMap<TargetKind, Map<string, TargetRecord>>,
  automatic: AutomaticTargets,
): InternalReferenceFinding[] {
  const missing: { reference: ReferenceRecord; label: ReferenceLabel }[] = [];
  const tally = new Map<string, { found: Set<string>; missing: Set<string> }>();
  references.forEach((reference) => {
    const targets = byKind.get(reference.targetKind) ?? new Map<string, TargetRecord>();
    const isHeading = reference.targetKind === "heading";
    if (targets.size === 0 && !(isHeading && automatic.labels.size > 0)) return;
    const counts = tally.get(reference.wordLabel) ?? { found: new Set(), missing: new Set() };
    tally.set(reference.wordLabel, counts);
    reference.labels.forEach((label) => {
      const key = label.key.replace(/^\(|\)$/gu, "");
      const isKnown = isHeading && (automatic.labels.has(key) || automatic.typed.has(key));
      if (targets.has(label.key) || isKnown) counts.found.add(key);
      else if (!isHeading || !cannotTell(reference, key, targets, automatic)) {
        counts.missing.add(key);
        missing.push({ reference, label });
      }
    });
  });
  return missing.flatMap(({ reference, label }) => {
    const { targetKind, wordLabel, nodeId, documentStart: start, documentEnd: end } = reference;
    const counts = tally.get(wordLabel);
    // When most cannot be found, this numbering was not read; the references are not wrong.
    if (
      counts !== undefined &&
      counts.missing.size >= MANY &&
      counts.missing.size > counts.found.size
    )
      return [];
    const numbered = targetKind === "heading" && automatic.labels.size > 0;
    const hint = hintFor(label.key, byKind.get(targetKind) ?? new Map<string, TargetRecord>());
    return [
      makeFinding({
        nodeId,
        start,
        end,
        message: missingMessage(targetKind, wordLabel, label.display, numbered),
        evidence: reference.evidence,
        classification: "possible_inconsistency",
        ...(hint === null ? {} : { explanation: hint }),
        occurrenceKey: `missing:${targetKind}:${label.key}`,
      }),
    ];
  });
}

export function buildNotes(byKind: ReadonlyMap<TargetKind, Map<string, TargetRecord>>): string[] {
  const notes: string[] = [];
  const kinds = [
    "heading",
    "appendix",
    "schedule",
    "figure",
    "table",
    "chart",
  ] as const satisfies readonly TargetKind[];
  kinds.forEach((kind) => {
    if ((byKind.get(kind)?.size ?? 0) === 0) {
      notes.push(`no typed ${KIND_NOUNS[kind]} found; reference checks skipped`);
    }
  });
  return notes;
}

export function compareFindings(
  left: InternalReferenceFinding,
  right: InternalReferenceFinding,
): number {
  return (
    left.range.start - right.range.start ||
    left.range.end - right.range.end ||
    left.message.localeCompare(right.message)
  );
}

export function excludedReason(type: string): string {
  if (type === "header" || type === "footer") {
    return "header/footer content is outside the body scope";
  }
  if (type === "table" || type === "tableCell") return "table content is outside the body scope";
  if (type === "footnote" || type === "endnote") return "note content is outside the body scope";
  if (type === "comment") return "comment content is outside the body scope";
  if (type === "field") return "field-code content the snapshot cannot see";
  if (type === "textBox") return "text box content is outside the body scope";
  return `node type "${type}" is outside the heading, caption and body-paragraph scope`;
}

export function targetMessage(kind: TargetKind, display: string): string {
  if (kind === "heading") return `Heading number ${display} is duplicated.`;
  if (kind === "appendix") return `Appendix ${display} is duplicated.`;
  if (kind === "schedule") return `Schedule ${display} is duplicated.`;
  return `${KIND_LABELS[kind]} ${display} is duplicated.`;
}

export function missingMessage(
  targetKind: TargetKind,
  wordLabel: string,
  display: string,
  numbered = false,
): string {
  if (targetKind === "heading") {
    const noun = wordLabel.startsWith("Para") && numbered ? "paragraph" : "heading";
    return `${wordLabel} ${display} is mentioned but no ${noun} numbered ${display} was found`;
  }
  if (targetKind === "appendix") {
    return `Appendix ${display} is mentioned but no appendix labelled ${display} was found`;
  }
  if (targetKind === "schedule") {
    return `Schedule ${display} is mentioned but no schedule numbered ${display} was found`;
  }
  return `${KIND_LABELS[targetKind]} ${display} is mentioned but no ${targetKind} caption labelled ${display} was found`;
}

function isDigit(char: string): boolean {
  const code = char.charCodeAt(0) - 48;
  return code >= 0 && code <= 9;
}

function oneTrailingDigitApart(left: string, right: string): boolean {
  if (left.length !== right.length || left.length === 0) return false;
  if (left.slice(0, -1) !== right.slice(0, -1)) return false;
  const leftChar = left.charAt(left.length - 1);
  const rightChar = right.charAt(right.length - 1);
  if (!isDigit(leftChar) || !isDigit(rightChar)) return false;
  return Math.abs(Number(leftChar) - Number(rightChar)) === 1;
}

export function hintFor(
  missing: string,
  targets: ReadonlyMap<string, { readonly display: string }>,
): string | null {
  if (!isDigit(missing.charAt(missing.length - 1))) return null;
  const candidates: string[] = [];
  targets.forEach((target, key) => {
    if (oneTrailingDigitApart(missing, key)) candidates.push(target.display);
  });
  return candidates.length === 1 ? `Did you mean ${candidates[0]}?` : null;
}
