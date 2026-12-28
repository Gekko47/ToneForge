/** One list of a profile's versions: when, what changed, and which is in use. */
import {
  materialiseProfile,
  type ProfileRecord,
  type ProfileRevisionAction,
} from "../../core/domain/ProfileRecord";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { changedRows, type RowChange } from "./rowChanges";

export interface HistoryEntry {
  readonly revision: number;
  readonly at: string | null;
  readonly inUse: boolean;
  /** False for changes that were made and never used. */
  readonly used: boolean;
  readonly changes: readonly RowChange[];
  /** What no comparison can show, such as two profiles having been joined. */
  readonly note: string | null;
}

/** Steps that hold no new content: the list is of versions, not of button presses. */
const STEPS: ReadonlySet<ProfileRevisionAction> = new Set(["activated", "draft-discarded"]);

/** Newest first. The first version has nothing before it, so no changes. */
export function profileHistory(record: ProfileRecord): HistoryEntry[] {
  const used = new Set(record.published.map((entry) => entry.revision));
  const byRevision = new Map<number, (typeof record.revisions)[number]>();
  record.revisions.forEach((entry) => {
    if (!STEPS.has(entry.action)) byRevision.set(entry.revision, entry);
  });
  const entries: HistoryEntry[] = [];
  let before: StyleProfile | null = null;
  let lastUsed: StyleProfile | null = null;
  [...byRevision.values()]
    .sort((left, right) => left.revision - right.revision)
    .forEach((entry) => {
      const profile = materialiseProfile(record, entry.profile);
      const isUsed = used.has(entry.revision);
      const from: StyleProfile | null = isUsed ? (lastUsed ?? before) : before;
      const changes = from === null ? [] : changedRows(from, profile);
      const note = entry.detail.startsWith("Style and tone joined") ? entry.detail : null;
      before = profile;
      if (isUsed) lastUsed = profile;
      // A saved step that altered nothing would be a line with nothing to say.
      if (from !== null && changes.length === 0 && note === null && !isUsed) return;
      entries.push({
        revision: entry.revision,
        at: entry.at,
        inUse: entry.revision === record.activePublishedRevision,
        used: isUsed,
        changes,
        note,
      });
    });
  return entries.reverse();
}
