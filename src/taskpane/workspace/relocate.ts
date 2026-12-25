/**
 * Which new item is which old one after a re-scan. An edit above an occurrence
 * moves its offset, so occurrences of one identity are matched in document
 * order: as many as possible, with the least movement. A choice that another
 * equally good matching would make differently is not made at all.
 */
import { IGNORE_RELOCATION_TOLERANCE } from "../occurrenceIdentity";
import type { ReviewItem } from "./reviewItem";

interface Placed {
  readonly key: string;
  readonly offset: number;
}

/** One match outweighs any amount of movement. */
const MATCH = 1e9;

function byIdentity(items: readonly ReviewItem[]): Map<string, Placed[]> {
  const groups = new Map<string, Placed[]>();
  items.forEach((item) => {
    if (item.anchor === undefined) return;
    const group = groups.get(item.anchor.identity) ?? [];
    group.push({ key: item.key, offset: item.anchor.offset });
    groups.set(item.anchor.identity, group);
  });
  groups.forEach((group) => group.sort((left, right) => left.offset - right.offset));
  return groups;
}

function matchGroup(
  before: readonly Placed[],
  after: readonly Placed[],
  into: Map<string, string>,
): void {
  const width = after.length + 1;
  const score = (i: number, j: number): number => {
    const distance = Math.abs((after[j]?.offset ?? 0) - (before[i]?.offset ?? 0));
    return distance <= IGNORE_RELOCATION_TOLERANCE ? MATCH - distance : -Infinity;
  };
  const head = new Float64Array((before.length + 1) * width);
  const tail = new Float64Array((before.length + 1) * width);
  const at = (table: Float64Array, i: number, j: number): number => table[i * width + j] ?? 0;
  const rows = [...before.keys()];
  const columns = [...after.keys()];
  rows.forEach((i) => {
    columns.forEach((j) => {
      head[(i + 1) * width + j + 1] = Math.max(
        at(head, i, j + 1),
        at(head, i + 1, j),
        at(head, i, j) + score(i, j),
      );
    });
  });
  [...rows].reverse().forEach((i) => {
    [...columns].reverse().forEach((j) => {
      tail[i * width + j] = Math.max(
        at(tail, i + 1, j),
        at(tail, i, j + 1),
        at(tail, i + 1, j + 1) + score(i, j),
      );
    });
  });
  const best = at(tail, 0, 0);
  before.forEach((previous, i) => {
    const partners: string[] = [];
    let unmatched = false;
    Array.from({ length: after.length + 1 }, (_, j) => j).forEach((j) => {
      if (at(head, i, j) + at(tail, i + 1, j) === best) unmatched = true;
      const next = after[j];
      if (next !== undefined && at(head, i, j) + score(i, j) + at(tail, i + 1, j + 1) === best) {
        partners.push(next.key);
      }
    });
    const [only] = partners;
    if (only !== undefined && partners.length === 1 && !unmatched) into.set(previous.key, only);
  });
}

/** Old key to new key, for every anchored item that can be told apart. */
export function relocate(
  previous: readonly ReviewItem[],
  next: readonly ReviewItem[],
): Map<string, string> {
  const matched = new Map<string, string>();
  const after = byIdentity(next);
  byIdentity(previous).forEach((group, identity) => {
    matchGroup(group, after.get(identity) ?? [], matched);
  });
  return matched;
}
