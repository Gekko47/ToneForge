import { useEffect, useRef, useState } from "react";
import { watchTaskpaneVisibility } from "../../shared/office/taskpaneVisibility";

interface PaneVisibilityHandlers {
  onShown?: () => void;
  /** The pane was closed, or another add-in's pane opened over it. Not when collapsed. */
  onHidden?: () => void;
}

/**
 * Hear the pane open and close.
 *
 * Closing it hides the page and unloads nothing (ADR-0193), so whatever is promised to end
 * with the pane has to end here.
 */
export function usePaneVisibility(handlers: PaneVisibilityHandlers): void {
  const current = useRef(handlers);
  current.current = handlers;
  useEffect(() => {
    let active = true;
    let stop: (() => Promise<void>) | null = null;
    void watchTaskpaneVisibility(
      () => active && current.current.onShown?.(),
      () => active && current.current.onHidden?.(),
    ).then((remove) => {
      if (active) stop = remove;
      else void remove?.();
    });
    return () => {
      active = false;
      void stop?.();
    };
  }, []);
}

/** Whether the pane is on screen. A host that cannot say counts as shown. */
export function usePaneShown(): boolean {
  const [shown, setShown] = useState(true);
  usePaneVisibility({ onShown: () => setShown(true), onHidden: () => setShown(false) });
  return shown;
}
