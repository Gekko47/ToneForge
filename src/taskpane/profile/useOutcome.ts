/** Says what an action did, and gives focus a place when the control it was on has gone. */
import React from "react";
import { useShellAnnouncer } from "../shell/announcementContext";

/** One outcome to speak. A new object each time, so the same words can be said twice. */
export interface ProfileNotice {
  readonly text: string;
}

/** How long a closing dialog is waited for: a second in all. */
const FOCUS_CHECKS = 11;
const FOCUS_CHECK_MS = 100;

/** Speaks each new outcome. Returns a way to focus something inside the page. */
export function useOutcome(
  root: React.RefObject<HTMLElement | null>,
  notice: ProfileNotice | null,
): (selector: string) => boolean {
  const announce = useShellAnnouncer();
  const focusOn = React.useCallback(
    (selector: string): boolean => {
      const target = root.current?.querySelector<HTMLElement>(selector);
      target?.focus();
      return target !== null && target !== undefined;
    },
    [root],
  );

  React.useEffect(() => {
    if (notice === null) return undefined;
    announce(notice.text);
    // The control that was pressed often goes with the change it made, and a
    // dialog lets go of focus only once it has closed.
    let checks = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (): void => {
      const active = document.activeElement;
      if (active === document.body || active === null) {
        if (!focusOn("[data-sheet] h2")) focusOn("[data-profile-picker]");
      }
      checks += 1;
      if (checks < FOCUS_CHECKS) timer = setTimeout(settle, FOCUS_CHECK_MS);
    };
    settle();
    return () => clearTimeout(timer);
  }, [notice, announce, focusOn]);

  return focusOn;
}
