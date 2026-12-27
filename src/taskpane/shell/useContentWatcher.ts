import { useEffect, useRef } from "react";
import { createEmptyProfile } from "../../core/domain/StyleProfile";
import { createDocumentObserver } from "../../word/documentObserver";
import { usePersistedState } from "../state/usePersistedState";
import { usePaneShown } from "../state/usePaneVisibility";

/**
 * Whether the pane follows edits to the document: when the setting is on and the pane is
 * on screen. A closed pane does not read the document (ADR-0193), so an edit made
 * meanwhile is looked for when it is shown again.
 */
export function useWatching(onReturn: () => void): boolean {
  const { autoScan } = usePersistedState().settings;
  const shown = usePaneShown();
  const wasShown = useRef(shown);
  useEffect(() => {
    if (shown && !wasShown.current && autoScan) onReturn();
    wasShown.current = shown;
  }, [shown, autoScan, onReturn]);
  return autoScan && shown;
}

/**
 * Tell the open review that the document changed, for the pane with no profile.
 *
 * With no profile there is no review for the observer to run, so it is suspended from
 * the start and only reports. Without this the first result stayed on screen however
 * much the document changed, and could read as "No differences found" (ADR-0193).
 */
export function useContentWatcher(enabled: boolean, onChange: () => void): void {
  useEffect(() => {
    if (!enabled) return;
    const observer = createDocumentObserver({ profile: createEmptyProfile("No profile") });
    observer.setReviewSuspended(onChange);
    observer.startObserver();
    return () => observer.stopObserver();
  }, [enabled, onChange]);
}
