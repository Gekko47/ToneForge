/** Changes of protection, kept as they are made and ignored by reviews until *Use now*. */
import React from "react";
import type { PolicyDraft } from "../../core/domain/ProtectionDraft";
import { loadProtectionDraft, saveProtectionDraft } from "../../core/state/protection";

/** Typing pauses for this long before it is saved. */
const SAVE_AFTER_MS = 400;

const PARTS = ["protection", "scope", "rules"] as const;

function changedParts(draft: PolicyDraft, saved: PolicyDraft): (typeof PARTS)[number][] {
  return PARTS.filter((part) => JSON.stringify(draft[part]) !== JSON.stringify(saved[part]));
}

export interface ProtectionDraftState {
  readonly draft: PolicyDraft;
  readonly setDraft: React.Dispatch<React.SetStateAction<PolicyDraft>>;
  readonly changed: readonly (typeof PARTS)[number][];
  /** Forget a save that is waiting, because the changes are about to be used. */
  readonly stop: () => void;
}

/** `key` names the profile and the version in use. A new one replaces the draft. */
export function useProtectionDraft(
  id: string,
  key: string,
  saved: PolicyDraft,
): ProtectionDraftState {
  const [draft, setDraft] = React.useState<PolicyDraft>(() => loadProtectionDraft(id) ?? saved);
  const pending = React.useRef<(() => void) | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = React.useCallback((): void => {
    clearTimeout(timer.current);
    pending.current = null;
  }, []);
  const flush = React.useCallback((): void => {
    const write = pending.current;
    stop();
    write?.();
  }, [stop]);
  React.useEffect(() => flush, [flush]);

  const seeded = React.useRef(key);
  React.useEffect(() => {
    if (seeded.current === key) return;
    seeded.current = key;
    stop();
    setDraft(loadProtectionDraft(id) ?? saved);
  }, [id, key, saved, stop]);

  const changed = changedParts(draft, saved);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    clearTimeout(timer.current);
    pending.current = () => saveProtectionDraft(id, changed.length > 0 ? draft : null);
    timer.current = setTimeout(flush, SAVE_AFTER_MS);
    // Only a change of the draft is saved; `changed` follows from it.
  }, [draft]);

  return { draft, setDraft, changed, stop };
}
