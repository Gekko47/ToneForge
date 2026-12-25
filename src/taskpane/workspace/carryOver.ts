/** What each status and note belongs to once one engine's items are replaced. */
import { relocate } from "./relocate";
import type { ReviewItem } from "./reviewItem";
import type { ItemStatus } from "./statuses";

export interface CarryOverInput {
  readonly previous: readonly ReviewItem[];
  readonly next: readonly ReviewItem[];
  readonly settled: readonly ReviewItem[];
  readonly statuses: Readonly<Record<string, ItemStatus>>;
  readonly notes: Readonly<Record<string, string>>;
}

export interface CarryOver {
  /** Old key to new key, for the items that could be told apart. */
  readonly matched: ReadonlyMap<string, string>;
  readonly statuses: Record<string, ItemStatus>;
  readonly notes: Record<string, string>;
  readonly settled: ReviewItem[];
}

const STILL_REPORTED = "Changes were applied; this is still reported.";

export function carryOver({ previous, next, settled, ...before }: CarryOverInput): CarryOver {
  const keys = new Set(next.map((item) => item.key));
  const matched = relocate(previous, next);
  const source = new Map([...matched].map(([from, to]) => [to, from]));
  const statuses = { ...before.statuses };
  const notes = { ...before.notes };
  previous.forEach((item) => {
    delete statuses[item.key];
    delete notes[item.key];
  });
  const move = (from: string, to: string): void => {
    const status = before.statuses[from];
    const note = before.notes[from];
    if (status !== undefined) statuses[to] = status;
    if (note !== undefined) notes[to] = note;
  };
  next.forEach((item) => {
    // An anchored item is who it was matched to, not whoever had its key.
    const from = item.anchor === undefined ? item.key : source.get(item.key);
    if (from !== undefined) move(from, item.key);
  });

  const kept = settled.flatMap((item) => {
    if (!keys.has(item.key)) return [item];
    // A moved occurrence has taken the key of one already fixed.
    if (source.has(item.key)) {
      const key = `${item.key}#fixed`;
      move(item.key, key);
      statuses[key] = "fixed";
      return [{ ...item, key }];
    }
    // A settled item that is reported again was not fixed after all.
    statuses[item.key] = "open";
    notes[item.key] = STILL_REPORTED;
    return [];
  });

  // Work already marked fixed stays counted when the next review drops it.
  previous.forEach((item) => {
    if (before.statuses[item.key] !== "fixed") return;
    if (matched.has(item.key) || (item.anchor === undefined && keys.has(item.key))) return;
    const key = keys.has(item.key) ? `${item.key}#fixed` : item.key;
    kept.push({ ...item, key });
    move(item.key, key);
  });

  return { matched, statuses, notes, settled: kept };
}
