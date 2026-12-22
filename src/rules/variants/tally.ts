/**
 * Unified variant tally (Batch 18 / R:B2.1 step 2).
 *
 * One linear scan per scanner and eligible node. Only node-local, profile
 * independent scanner hits are cached; mapping into absolute document offsets,
 * window validation and exemption masks are recomputed for every run so a
 * changed view can never reuse stale offsets.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import {
  buildNodeExemptionIndex,
  configuredExceptionSet,
  findExemptionReason,
  type NodeExemptionIndex,
} from "./exemptions";
import type {
  ExemptionReason,
  VariantFamily,
  VariantOccurrence,
  VariantScanner,
  VariantScannerHit,
  VariantTallyContext,
} from "./types";

export interface VariantFormCount {
  readonly formId: string;
  readonly count: number;
  readonly firstOrder: number;
  readonly example: string;
}

export interface VariantGroupTally {
  readonly groupKey: string;
  readonly family: VariantFamily;
  readonly forms: readonly VariantFormCount[];
  readonly occurrences: readonly VariantOccurrence[];
  readonly exemptCount: number;
}

export interface VariantTallyOptions {
  /** Per-family configured exception surfaces (case-insensitive). */
  readonly exceptions?: Partial<Record<VariantFamily, readonly string[]>>;
}

export interface VariantTally {
  readonly groups: readonly VariantGroupTally[];
  readonly occurrences: readonly VariantOccurrence[];
  readonly exemptCount: number;
  readonly nonExemptCount: number;
  readonly unsupportedCount: number;
  readonly exemptionCounts: Readonly<Partial<Record<ExemptionReason, number>>>;
}

interface ScannedHit {
  readonly scanner: VariantScanner;
  readonly hit: VariantScannerHit;
}

interface NodeHitRecord {
  readonly index: number;
  readonly hits: readonly ScannedHit[];
}

const EMPTY_FORMATTING: object = Object.freeze({});

/**
 * Exemptions that would hide the family's whole signal: number/date forms are
 * never proper names, and capitalisation/abbreviation families exist to measure
 * casing itself, so the capitalised-mid-sentence proper-name heuristic cannot
 * apply to them.
 */
const SKIP_PROPER_NAME_FAMILIES: ReadonlySet<VariantFamily> = new Set([
  "numbers",
  "capitalisation",
  "abbreviations",
  "citation",
  "usage",
]);

interface MutableGroup {
  readonly groupKey: string;
  readonly family: VariantFamily;
  readonly forms: Map<string, MutableFormCount>;
  readonly occurrences: VariantOccurrence[];
  exemptCount: number;
}

interface MutableFormCount {
  formId: string;
  count: number;
  firstOrder: number;
  example: string;
}

const SCAN_CACHE = new WeakMap<
  readonly DocumentNode[],
  WeakMap<readonly VariantScanner[], WeakMap<object, readonly NodeHitRecord[]>>
>();

function scanNodes(
  ruleContext: VariantTallyContext,
  scanners: readonly VariantScanner[],
): readonly NodeHitRecord[] {
  const nodes = ruleContext.examinedNodes;
  const formattingKey = (ruleContext.context.formatting ?? EMPTY_FORMATTING) as object;
  const cached = SCAN_CACHE.get(nodes)?.get(scanners)?.get(formattingKey);
  if (cached !== undefined) return cached;

  const hitsByNode: ScannedHit[][] = nodes.map(() => []);
  scanners.forEach((scanner) => {
    if (scanner.scanDocument !== undefined) {
      scanner.scanDocument(ruleContext, (nodeIndex, groupKey, formId, start, end, options) => {
        const bucket = hitsByNode[nodeIndex];
        if (bucket === undefined) return;
        bucket.push({
          scanner,
          hit: {
            groupKey,
            formId,
            start,
            end,
            ...(options === undefined ? {} : { options }),
          },
        });
      });
      return;
    }
    nodes.forEach((node, index) => {
      const text = node.text ?? "";
      if (text.length === 0) return;
      const bucket = hitsByNode[index];
      if (bucket === undefined) return;
      scanner.scan(text, (groupKey, formId, start, end, options) => {
        bucket.push({
          scanner,
          hit: {
            groupKey,
            formId,
            start,
            end,
            ...(options === undefined ? {} : { options }),
          },
        });
      });
    });
  });

  const records: NodeHitRecord[] = [];
  hitsByNode.forEach((hits, index) => {
    if (hits.length > 0) records.push({ index, hits: Object.freeze(hits) });
  });

  const frozen = Object.freeze(records);
  let byScanner = SCAN_CACHE.get(nodes);
  if (byScanner === undefined) {
    byScanner = new WeakMap();
    SCAN_CACHE.set(nodes, byScanner);
  }
  let byFormatting = byScanner.get(scanners);
  if (byFormatting === undefined) {
    byFormatting = new WeakMap();
    byScanner.set(scanners, byFormatting);
  }
  byFormatting.set(formattingKey, frozen);
  return frozen;
}

function mapHit(
  ruleContext: VariantTallyContext,
  scanner: VariantScanner,
  record: NodeHitRecord,
  hit: VariantScannerHit,
): VariantOccurrence | null {
  const node = ruleContext.examinedNodes[record.index];
  if (node === undefined) return null;
  const nodeText = node.text ?? "";
  if (
    !Number.isInteger(hit.start) ||
    !Number.isInteger(hit.end) ||
    hit.start < 0 ||
    hit.end <= hit.start ||
    hit.end > nodeText.length
  ) {
    return null;
  }
  const source = node.sourceRange;
  if (source?.startOffset === undefined || source.endOffset === undefined) return null;
  const slice = nodeText.slice(hit.start, hit.end);
  const documentStart = source.startOffset + hit.start;
  const documentEnd = source.startOffset + hit.end;
  if (documentEnd > source.endOffset) return null;

  const identity = ruleContext.context.identity;
  if (identity.fullText.length === 0 || identity.analysisText.length === 0) return null;
  if (documentEnd > identity.fullText.length) return null;
  if (identity.fullText.slice(documentStart, documentEnd) !== slice) return null;
  const localStart = documentStart - identity.analysisStart;
  const localEnd = documentEnd - identity.analysisStart;
  if (localStart < 0 || localEnd > identity.analysisText.length) return null;
  if (identity.analysisText.slice(localStart, localEnd) !== slice) return null;

  return {
    nodeId: node.nodeId,
    nodeStart: hit.start,
    nodeEnd: hit.end,
    documentStart,
    documentEnd,
    text: slice,
    formId: hit.formId,
    groupKey: hit.groupKey,
    family: scanner.family,
    ...(hit.start > 0 ? { prevChar: nodeText.charAt(hit.start - 1) } : {}),
  };
}

function formCountList(forms: Map<string, MutableFormCount>): VariantFormCount[] {
  return [...forms.values()]
    .sort((left, right) => right.count - left.count || left.firstOrder - right.firstOrder)
    .map((form) => ({
      formId: form.formId,
      count: form.count,
      firstOrder: form.firstOrder,
      example: form.example,
    }));
}

function countExemption(
  counts: Partial<Record<ExemptionReason, number>>,
  reason: ExemptionReason,
): void {
  counts[reason] = (counts[reason] ?? 0) + 1;
}

function recordExemptOccurrence(
  groups: Map<string, MutableGroup>,
  occurrence: VariantOccurrence,
): void {
  const key = `${occurrence.family}\u0000${occurrence.groupKey}`;
  let group = groups.get(key);
  if (group === undefined) {
    group = {
      groupKey: occurrence.groupKey,
      family: occurrence.family,
      forms: new Map(),
      occurrences: [],
      exemptCount: 0,
    };
    groups.set(key, group);
  }
  group.exemptCount += 1;
}

function recordNonExemptOccurrence(
  groups: Map<string, MutableGroup>,
  occurrence: VariantOccurrence,
  order: number,
): void {
  const key = `${occurrence.family}\u0000${occurrence.groupKey}`;
  let group = groups.get(key);
  if (group === undefined) {
    group = {
      groupKey: occurrence.groupKey,
      family: occurrence.family,
      forms: new Map(),
      occurrences: [],
      exemptCount: 0,
    };
    groups.set(key, group);
  }
  group.occurrences.push(occurrence);
  const existing = group.forms.get(occurrence.formId);
  if (existing === undefined) {
    group.forms.set(occurrence.formId, {
      formId: occurrence.formId,
      count: 1,
      firstOrder: order,
      example: occurrence.text,
    });
    return;
  }
  existing.count += 1;
}

/** Collect one shared tally across every scanner and examined node. */
export function collectVariantTally(
  ruleContext: VariantTallyContext,
  scanners: readonly VariantScanner[],
  options: VariantTallyOptions = {},
): VariantTally {
  const records = scanNodes(ruleContext, scanners);
  const exceptionSets = new Map<VariantFamily, ReadonlySet<string>>();
  const exemptionIndexes = new Map<number, NodeExemptionIndex>();

  const groups = new Map<string, MutableGroup>();
  const occurrences: VariantOccurrence[] = [];
  const exemptionCounts: Partial<Record<ExemptionReason, number>> = {};
  let exemptCount = 0;
  let nonExemptCount = 0;
  let unsupportedCount = 0;

  records.forEach((record) => {
    const node = ruleContext.examinedNodes[record.index];
    if (node === undefined) return;
    record.hits.forEach(({ scanner, hit }) => {
      const mapped = mapHit(ruleContext, scanner, record, hit);
      if (mapped === null) {
        unsupportedCount += 1;
        return;
      }
      let exceptionSet = exceptionSets.get(mapped.family);
      if (exceptionSet === undefined) {
        exceptionSet = configuredExceptionSet(options.exceptions?.[mapped.family]);
        exceptionSets.set(mapped.family, exceptionSet);
      }
      let index = exemptionIndexes.get(record.index);
      if (index === undefined) {
        index = buildNodeExemptionIndex(node.text ?? "");
        exemptionIndexes.set(record.index, index);
      }
      const quoteGlyph =
        mapped.groupKey === "typography:double-quotes" ||
        mapped.groupKey === "typography:outer-quotes";
      const reason = findExemptionReason({
        text: node.text ?? "",
        start: mapped.nodeStart,
        end: mapped.nodeEnd,
        hitText: mapped.text,
        index,
        configuredExceptions: exceptionSet,
        protectedNode: node.includedInGovernance === false,
        skipProperNameCheck: SKIP_PROPER_NAME_FAMILIES.has(mapped.family),
        skipQuotedExemption: quoteGlyph || hit.options?.skipQuotedExemption === true,
        skipUrlExemption: hit.options?.skipUrlExemption === true,
      });
      if (reason === undefined) {
        const fresh: VariantOccurrence = mapped;
        occurrences.push(fresh);
        recordNonExemptOccurrence(groups, fresh, nonExemptCount);
        nonExemptCount += 1;
        return;
      }
      const exempt: VariantOccurrence = { ...mapped, exempt: reason };
      occurrences.push(exempt);
      recordExemptOccurrence(groups, exempt);
      exemptCount += 1;
      countExemption(exemptionCounts, reason);
    });
  });

  return {
    groups: [...groups.values()].map((group) => ({
      groupKey: group.groupKey,
      family: group.family,
      forms: formCountList(group.forms),
      occurrences: group.occurrences,
      exemptCount: group.exemptCount,
    })),
    occurrences,
    exemptCount,
    nonExemptCount,
    unsupportedCount,
    exemptionCounts,
  };
}
