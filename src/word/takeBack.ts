/**
 * Takes back the tracked changes that ToneForge has just written, and no others (ADR-0204).
 *
 * This is the one place that rejects a tracked change. Word gives a tracked change no
 * identity, and shows ToneForge's under the author's own name, so ours are known only by
 * comparing the list before the write with the list after it. Unless today's list is still
 * exactly the one left by the write, nothing is rejected.
 */
import { runInWord } from "../shared/office/officeHelpers";

/** One line for each tracked change, in document order. */
export type TrackedList = readonly string[];

const MORE = ["items/author", "items/date", "items/type", "items/text"].join(",");

const signature = ({ author, date, type, text }: Office.TrackedChange): string =>
  JSON.stringify([author, date === null ? "" : new Date(date).toISOString(), type, text]);

async function load(context: Office.Context): Promise<Office.TrackedChange[] | null> {
  const { body } = context.document;
  if (typeof body.getTrackedChanges !== "function") return null;
  const changes = body.getTrackedChanges();
  changes.load(MORE);
  await context.sync();
  return changes.items;
}

/** Null where Word cannot list its tracked changes. */
export function readTrackedList(): Promise<TrackedList | null> {
  return runInWord(async (context) => (await load(context))?.map(signature) ?? null);
}

/** Where the new changes stand in `after`, or null when that is not certain. */
export function newlyTracked(before: TrackedList, after: TrackedList): number[] | null {
  const known = new Set(before);
  const fresh = after.flatMap((entry, index) => (known.has(entry) ? [] : [index]));
  // A new change that reads like an older one cannot be told from it.
  return fresh.length > 0 && fresh.length === after.length - before.length ? fresh : null;
}

const same = (a: TrackedList, b: TrackedList): boolean =>
  a.length === b.length && a.every((entry, index) => entry === b[index]);

/** False, with nothing rejected, when the list is no longer the one the write left. */
export function rejectWritten(after: TrackedList, ours: readonly number[]): Promise<boolean> {
  return runInWord(async (context) => {
    const items = await load(context);
    if (items === null || !same(items.map(signature), after)) return false;
    const chosen = ours.flatMap((index) => items[index] ?? []);
    if (chosen.length !== ours.length) return false;
    if (chosen.some(({ reject }) => typeof reject !== "function")) return false;
    chosen.forEach((change) => change.reject?.());
    await context.sync();
    return true;
  });
}
