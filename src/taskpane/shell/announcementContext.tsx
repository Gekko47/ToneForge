import React from "react";
import { useAnnouncement, type AnnouncementController } from "../settings/useAnnouncement";

/*
 * NVDA reads no polite live region inside Word's task pane, but does read `ariaNotify`
 * (heard in Word 16.0, ADR-0193). Where it exists it speaks alone, so nothing is said twice.
 */
type Notifier = (message: string) => void;

function hostNotifier(): Notifier | null {
  const host = document as Document & { ariaNotify?: Notifier };
  return typeof host.ariaNotify === "function" ? (message) => host.ariaNotify?.(message) : null;
}

const ShellAnnouncementContext = React.createContext<AnnouncementController | null>(null);

/**
 * Provides the pane's one announcement controller above both shells.
 *
 * Living at the router rather than inside each AppShell means navigating between
 * routes, or switching between the no-profile and profiled shells, does not
 * replace the live region with a fresh empty one.
 */
export function AnnouncementProvider({ children }: { children: React.ReactNode }): React.ReactNode {
  const controller = useAnnouncement();
  const { message, sequence } = controller;
  const notifies = hostNotifier() !== null;
  React.useEffect(() => {
    if (message !== null && sequence > 0) hostNotifier()?.(message);
  }, [message, sequence]);
  return (
    <ShellAnnouncementContext.Provider value={controller}>
      {/*
        The one polite live region for the whole pane. It lives above the shell
        conditional so switching between the no-profile and profiled shells does
        not unmount the region and replace it with an empty one (ADR-0062).
      */}
      <p
        className="sr-only"
        role="status"
        aria-live={notifies ? "off" : "polite"}
        data-shell-announcement="true"
      >
        {message === null ? null : <span key={sequence}>{message}</span>}
      </p>
      {children}
    </ShellAnnouncementContext.Provider>
  );
}

export function useShellAnnouncement(): AnnouncementController {
  const controller = React.useContext(ShellAnnouncementContext);
  if (controller === null) {
    throw new Error("useShellAnnouncement must be used inside AnnouncementProvider");
  }
  return controller;
}

export function useOptionalShellAnnouncement(): AnnouncementController | null {
  return React.useContext(ShellAnnouncementContext);
}

/**
 * Announce a message whenever it changes, through the shell's one live region.
 *
 * The initial value is skipped: it is already visible text rather than an event
 * that just happened. Outside a provider (standalone component renders) there is
 * no pane region to speak from, so this is a no-op.
 *
 * The cleanup cancels only a pending announcement owned by this hook. It runs on
 * each message change (so a transition to `null`, such as an assertive error
 * replacing polite copy, cannot let the earlier polite sentence arrive late) and
 * on unmount. It leaves the settled message and other surfaces' pending
 * announcements alone.
 */
export function useShellAnnouncementOnChange(message: string | null): void {
  const controller = useOptionalShellAnnouncement();
  const previous = React.useRef<string | null>(message);
  const owner = React.useRef<object>({});
  React.useEffect(() => {
    if (message !== previous.current) {
      previous.current = message;
      if (message !== null) controller?.announce(message, owner.current);
    }
    return () => {
      controller?.cancelPending(owner.current);
    };
  }, [message, controller]);
}

/**
 * An event-driven announcement owned by the calling component.
 *
 * A pending message from a surface that unmounted — or an async outcome that
 * settles after unmount — must not speak over the page the user moved to. The
 * owner is cancelled on unmount, and late calls are ignored once disposed.
 */
export function useShellAnnouncer(): (message: string) => void {
  const controller = useOptionalShellAnnouncement();
  const controllerRef = React.useRef(controller);
  controllerRef.current = controller;
  const owner = React.useRef<object>({});
  const active = React.useRef(true);
  /*
   * Cleanup is for unmount only. `controller` is a new object whenever the
   * settled message changes, and depending on it here ran cleanup between the
   * click and its pending timer, cancelling the announcement the click made.
   */
  React.useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      controllerRef.current?.cancelPending(owner.current);
    };
  }, []);
  return React.useCallback((message: string) => {
    if (!active.current) return;
    controllerRef.current?.announce(message, owner.current);
  }, []);
}

/** Announce a route change once, without speaking the initial page title. */
export function useRouteStatusAnnouncement(routeLabel: string): void {
  const { announce, cancelPending } = useShellAnnouncement();
  const previous = React.useRef(routeLabel);
  const owner = React.useRef<object>({});
  React.useEffect(() => {
    if (previous.current === routeLabel) return;
    previous.current = routeLabel;
    announce(routeLabel, owner.current);
  }, [routeLabel, announce]);
  React.useEffect(() => () => cancelPending(owner.current), [cancelPending]);
}
