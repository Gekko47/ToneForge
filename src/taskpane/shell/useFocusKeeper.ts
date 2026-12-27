/**
 * Focus never falls to the page body.
 *
 * Many buttons remove themselves: "Got it", "Undo", "Close options". The browser
 * then drops focus, and a keyboard or screen-reader user is sent back to the top.
 * When that happens and nothing has claimed focus, it moves to the first control
 * left in the smallest area that held the old one.
 */
import { useEffect } from "react";

/** Long enough for a dialog, a sheet or a list to place focus itself first. */
const SETTLE_MS = 60;

const CONTROLS =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]:not([data-tabster-dummy])';

function firstControl(area: Element): HTMLElement | undefined {
  return [...area.querySelectorAll<HTMLElement>(CONTROLS)].find(
    (control) =>
      control.tabIndex >= 0 &&
      control.closest('[aria-hidden="true"]') === null &&
      (typeof control.checkVisibility !== "function" || control.checkVisibility()),
  );
}

export function useFocusKeeper(): void {
  useEffect(() => {
    let held: Element[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;

    function remember(event: FocusEvent): void {
      held = [];
      let area = event.target instanceof Element ? event.target : null;
      while (area !== null && area !== document.body) {
        held.push(area);
        area = area.parentElement;
      }
    }

    function lost(): boolean {
      return held[0]?.isConnected === false && document.activeElement === document.body;
    }

    function restore(): void {
      if (!lost()) return;
      for (const area of held.filter((entry) => entry.isConnected)) {
        const control = firstControl(area);
        if (control !== undefined) {
          control.focus();
          return;
        }
      }
    }

    const watcher = new MutationObserver(() => {
      if (!lost()) return;
      clearTimeout(timer);
      timer = setTimeout(restore, SETTLE_MS);
    });
    document.addEventListener("focusin", remember);
    watcher.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      watcher.disconnect();
      document.removeEventListener("focusin", remember);
    };
  }, []);
}
