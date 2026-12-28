/**
 * The profile in use, while its author changes it.
 *
 * Every edit is kept as a draft as it is made, so leaving the page loses
 * nothing. Reviews go on using the version in use until *Use now* (ADR-0195).
 */
import React from "react";
import {
  editableProfile,
  effectiveProfile,
  type ProfileRecord,
} from "../../core/domain/ProfileRecord";
import {
  goBackTo,
  hasUnusedDraft,
  putInUse,
  saveEdit,
  undoEdits,
} from "../../core/domain/profileVersions";
import { StyleProfileSchema, type StyleProfile } from "../../core/domain/StyleProfile";
import {
  loadProfileRecord,
  loadState,
  saveProfileRecord,
  setActiveProfile,
} from "../../core/state";
import { selectActiveRecord } from "../../core/state/profileSelectors";
import { usePersistedState } from "../state/usePersistedState";
import { changedRows, type RowChange } from "./rowChanges";

/** Typing pauses for this long before it is saved. */
const SAVE_AFTER_MS = 400;

interface Edited {
  readonly recordId: string;
  /** The stored revision these edits were made on. Another one replaces them. */
  readonly on: number;
  readonly profile: StyleProfile;
}

export interface ProfileDraft {
  readonly record: ProfileRecord | null;
  /** What the page shows: the edits, when there are any. */
  readonly profile: StyleProfile | null;
  readonly changes: readonly RowChange[];
  readonly error: string | null;
  readonly edit: (change: (profile: StyleProfile) => StyleProfile) => void;
  /** Save anything still being typed. False when it cannot be saved. */
  readonly flush: () => boolean;
  readonly useNow: () => boolean;
  readonly undo: () => void;
  readonly goBack: (revision: number) => void;
}

const REFUSED = "One of these values cannot be used, so it was not saved.";

function now(): string {
  return new Date().toISOString();
}

/** The record as it is stored at this moment, not as it was drawn. */
function storedRecord(): ProfileRecord | null {
  return selectActiveRecord(loadState());
}

export function useProfileDraft(): ProfileDraft {
  const record = selectActiveRecord(usePersistedState());
  const [edited, setEdited] = React.useState<Edited | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const waiting = React.useRef<Edited | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The draft this visit made, so that its edits share one revision. */
  const own = React.useRef<{ id: string; revision: number } | null>(null);

  const stored = record === null ? null : editableProfile(record);
  const live =
    edited !== null && edited.recordId === record?.id && edited.on === stored?.revision
      ? edited.profile
      : stored;

  const flush = React.useCallback((): boolean => {
    clearTimeout(timer.current);
    const pending = waiting.current;
    if (pending === null) return true;
    const target = loadProfileRecord(pending.recordId);
    const parsed = StyleProfileSchema.safeParse(pending.profile);
    if (target === null) {
      waiting.current = null;
      return true;
    }
    if (!parsed.success) {
      setError(REFUSED);
      return false;
    }
    waiting.current = null;
    const mine = own.current?.id === target.id ? own.current.revision : null;
    const saved = saveEdit(target, parsed.data, now(), mine);
    const revision = saved.draft?.revision ?? 0;
    own.current = { id: target.id, revision };
    // Kept as typed: the saved copy is tidied, and a field must not change under the cursor.
    setEdited({ ...pending, on: revision });
    setError(null);
    saveProfileRecord(saved);
    return true;
  }, []);

  React.useEffect(() => () => void flush(), [flush]);

  function edit(change: (profile: StyleProfile) => StyleProfile): void {
    const target = storedRecord();
    const base = target === null ? null : editableProfile(target);
    if (target === null || base === null) return;
    const from = waiting.current?.recordId === target.id ? waiting.current.profile : (live ?? base);
    const next: Edited = { recordId: target.id, on: base.revision, profile: change(from) };
    waiting.current = next;
    setEdited(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_AFTER_MS);
  }

  function commit(step: (stored: ProfileRecord) => ProfileRecord): void {
    const target = storedRecord();
    if (target === null) return;
    const next = step(target);
    setEdited(null);
    setError(null);
    own.current = null;
    saveProfileRecord(next);
    // A profile used only because it was the first becomes the chosen one.
    if (loadState().activeProfileId !== next.id) setActiveProfile(next.id);
  }

  const inUse = record === null ? null : effectiveProfile(record);
  const changes = React.useMemo(
    () => (inUse === null || live === null ? [] : changedRows(inUse, live)),
    [inUse, live],
  );

  return {
    record,
    profile: live,
    changes,
    error,
    edit,
    flush,
    useNow: () => {
      if (!flush()) return false;
      commit((target) => (hasUnusedDraft(target) ? putInUse(target, now()) : target));
      return true;
    },
    undo: () => {
      clearTimeout(timer.current);
      waiting.current = null;
      commit((target) => undoEdits(target, now()));
    },
    goBack: (revision) => {
      flush();
      commit((target) => goBackTo(target, revision, now()));
    },
  };
}
