/**
 * Deterministic stratified sampling of tone segments (Batch 36 / W4.4).
 *
 * When every section can keep its first and last segment it does, and the rest
 * of the cap is shared by section words and spread evenly. Otherwise each
 * section keeps one representative, and when even that cannot fit, sections are
 * chosen evenly by word position. What was dropped is always reported.
 */
import type { ToneSegment } from "./segmenter";

export interface SamplingResult {
  readonly segments: readonly ToneSegment[];
  readonly sampled: boolean;
  /** Eligible segments left out of the run. */
  readonly segmentsOmitted: number;
  readonly sectionsOmitted: number;
  /** True when some section lost its first or last segment. */
  readonly edgePairCoverageLimited: boolean;
}

interface SectionGroup {
  readonly segments: readonly ToneSegment[];
  readonly words: number;
}

function groupBySection(segments: readonly ToneSegment[]): SectionGroup[] {
  const bySection = new Map<string, ToneSegment[]>();
  segments.forEach((segment) => {
    const list = bySection.get(segment.sectionId) ?? [];
    list.push(segment);
    bySection.set(segment.sectionId, list);
  });
  return [...bySection.values()].map((list) => ({
    segments: list,
    words: list.reduce((total, segment) => total + segment.wordCount, 0),
  }));
}

/** `count` items of `list`, centred in equal strides. */
function spread<T>(list: readonly T[], count: number): T[] {
  if (count >= list.length) return [...list];
  return Array.from({ length: count }, (_unused, index) => {
    return list[Math.floor(((index + 0.5) * list.length) / count)] as T;
  });
}

/** Share `slots` by weight, never above each capacity (largest remainder). */
function apportion(
  slots: number,
  weights: readonly number[],
  capacities: readonly number[],
): number[] {
  const shares = weights.map(() => 0);
  let remaining = slots;
  while (remaining > 0) {
    const open = shares.flatMap((share, index) =>
      share < (capacities[index] ?? 0) ? [index] : [],
    );
    if (open.length === 0) break;
    const total = open.reduce((sum, index) => sum + (weights[index] ?? 0), 0);
    const quotas = open.map((index) => ({
      index,
      quota: total === 0 ? 0 : (remaining * (weights[index] ?? 0)) / total,
    }));
    let granted = 0;
    quotas.forEach(({ index, quota }) => {
      const add = Math.min(Math.floor(quota), (capacities[index] ?? 0) - (shares[index] ?? 0));
      shares[index] = (shares[index] ?? 0) + add;
      granted += add;
    });
    remaining -= granted;
    if (granted > 0) continue;
    quotas
      .sort((left, right) => (right.quota % 1) - (left.quota % 1) || left.index - right.index)
      .slice(0, remaining)
      .forEach(({ index }) => {
        shares[index] = (shares[index] ?? 0) + 1;
        remaining -= 1;
      });
  }
  return shares;
}

function sectionsByPosition(groups: readonly SectionGroup[], cap: number): Set<number> {
  const total = groups.reduce((sum, group) => sum + group.words, 0);
  const chosen = new Set<number>();
  let cursor = 0;
  let before = 0;
  Array.from({ length: cap }).forEach((_unused, slot) => {
    const target = ((slot + 0.5) * total) / cap;
    while (cursor < groups.length - 1 && before + (groups[cursor]?.words ?? 0) <= target) {
      before += groups[cursor]?.words ?? 0;
      cursor += 1;
    }
    chosen.add(cursor);
  });
  let index = 0;
  while (chosen.size < cap && index < groups.length) {
    chosen.add(index);
    index += 1;
  }
  return chosen;
}

function withExtras(groups: readonly SectionGroup[], keep: Set<ToneSegment>, cap: number): void {
  const rest = groups.map((group) => group.segments.filter((segment) => !keep.has(segment)));
  const shares = apportion(
    cap - keep.size,
    groups.map((group) => group.words),
    rest.map((list) => list.length),
  );
  rest.forEach((list, index) => {
    spread(list, shares[index] ?? 0).forEach((segment) => keep.add(segment));
  });
}

function selectSegments(groups: readonly SectionGroup[], cap: number): Set<ToneSegment> {
  const keep = new Set<ToneSegment>();
  const edges = groups.map((group) => {
    return [...new Set([group.segments[0], group.segments[group.segments.length - 1]])];
  });
  if (edges.reduce((total, pair) => total + pair.length, 0) <= cap) {
    edges.flat().forEach((segment) => segment !== undefined && keep.add(segment));
    withExtras(groups, keep, cap);
    return keep;
  }
  if (groups.length <= cap) {
    groups.forEach((group) => {
      const first = group.segments[0];
      if (first !== undefined) keep.add(first);
    });
    const lasts = groups.flatMap((group) => {
      const last = group.segments[group.segments.length - 1];
      return last === undefined || keep.has(last) ? [] : [last];
    });
    spread(lasts, cap - keep.size).forEach((segment) => keep.add(segment));
    return keep;
  }
  const chosen = sectionsByPosition(groups, cap);
  groups.forEach((group, index) => {
    const first = group.segments[0];
    if (chosen.has(index) && first !== undefined) keep.add(first);
  });
  return keep;
}

/** Keep at most `cap` segments, in document order. */
export function sampleSegments(segments: readonly ToneSegment[], cap: number): SamplingResult {
  if (segments.length <= cap) {
    return {
      segments,
      sampled: false,
      segmentsOmitted: 0,
      sectionsOmitted: 0,
      edgePairCoverageLimited: false,
    };
  }
  const groups = groupBySection(segments);
  const keep = selectSegments(groups, cap);
  const selected = segments.filter((segment) => keep.has(segment));
  const lost = (segment: ToneSegment | undefined): boolean =>
    segment === undefined || !keep.has(segment);
  return {
    segments: selected,
    sampled: true,
    segmentsOmitted: segments.length - selected.length,
    sectionsOmitted: groups.filter((group) => group.segments.every(lost)).length,
    edgePairCoverageLimited: groups.some(
      (group) => lost(group.segments[0]) || lost(group.segments[group.segments.length - 1]),
    ),
  };
}
