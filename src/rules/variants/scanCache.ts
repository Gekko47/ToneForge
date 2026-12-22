/**
 * Variant scan caching (Batch 32).
 *
 * Scanner hits are node-local and profile independent, so they are cached per
 * examined-node array, scanner and formatting snapshot. Offsets, exemptions and
 * occurrence mapping stay in `tally.ts` and are recomputed every run.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type {
  VariantFamily,
  VariantScanner,
  VariantScannerHit,
  VariantTallyContext,
} from "./types";

export interface ScannedHit {
  readonly scanner: VariantScanner;
  readonly hit: VariantScannerHit;
}

export interface NodeHitRecord {
  readonly index: number;
  readonly hits: readonly ScannedHit[];
}

const EMPTY_FORMATTING: object = Object.freeze({});

const SCAN_CACHE = new WeakMap<
  readonly DocumentNode[],
  WeakMap<VariantScanner, WeakMap<object, readonly NodeHitRecord[]>>
>();
const FAMILY_SCANNERS = new WeakMap<
  readonly VariantScanner[],
  Map<VariantFamily, readonly VariantScanner[]>
>();

/** Stable per-family scanner list so each rule tallies only its own family. */
export function scannersForFamily(
  scanners: readonly VariantScanner[],
  family: VariantFamily,
): readonly VariantScanner[] {
  let byFamily = FAMILY_SCANNERS.get(scanners);
  if (byFamily === undefined) {
    byFamily = new Map();
    FAMILY_SCANNERS.set(scanners, byFamily);
  }
  const cached = byFamily.get(family);
  if (cached !== undefined) return cached;
  const filtered = Object.freeze(scanners.filter((scanner) => scanner.family === family));
  byFamily.set(family, filtered);
  return filtered;
}

function scanOneScanner(
  ruleContext: VariantTallyContext,
  scanner: VariantScanner,
  nodes: readonly DocumentNode[],
  formattingKey: object,
): readonly NodeHitRecord[] {
  const cached = SCAN_CACHE.get(nodes)?.get(scanner)?.get(formattingKey);
  if (cached !== undefined) return cached;

  const hitsByNode: ScannedHit[][] = nodes.map(() => []);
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
  } else {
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
  }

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
  let byFormatting = byScanner.get(scanner);
  if (byFormatting === undefined) {
    byFormatting = new WeakMap();
    byScanner.set(scanner, byFormatting);
  }
  byFormatting.set(formattingKey, frozen);
  return frozen;
}

export function scanNodes(
  ruleContext: VariantTallyContext,
  scanners: readonly VariantScanner[],
): readonly NodeHitRecord[] {
  const nodes = ruleContext.examinedNodes;
  const formattingKey = (ruleContext.context.formatting ?? EMPTY_FORMATTING) as object;
  if (scanners.length === 1) {
    const only = scanners[0];
    return only === undefined ? [] : scanOneScanner(ruleContext, only, nodes, formattingKey);
  }
  const byIndex = new Map<number, ScannedHit[]>();
  scanners.forEach((scanner) => {
    scanOneScanner(ruleContext, scanner, nodes, formattingKey).forEach((record) => {
      const bucket = byIndex.get(record.index) ?? [];
      record.hits.forEach((entry) => bucket.push(entry));
      byIndex.set(record.index, bucket);
    });
  });
  return Object.freeze(
    [...byIndex.entries()]
      .sort(([left], [right]) => left - right)
      .map(([index, hits]) => ({ index, hits: Object.freeze(hits) })),
  );
}
