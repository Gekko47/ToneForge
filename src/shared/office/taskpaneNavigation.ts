/**
 * Where a ribbon or context-menu button asks the pane to go.
 *
 * The buttons and the pane are one page in one shared runtime (ADR-0193), so the request
 * is a value in memory: handed to the pane when it is mounted, or kept until it is. It
 * holds no document text, and is taken once so that an old request cannot act again.
 */

export type TaskpaneTarget =
  /** The findings list. */
  | "review"
  | "debugging"
  | "findings"
  | "ai-review"
  | "profile"
  | "governance-policy"
  /** The page that reviews the selected text. */
  | "semantic-review";

/**
 * What the pane should do on arrival, beyond opening the page.
 *
 * Both are local reads of the document. Neither sends anything, so both may run without
 * another press.
 */
export type TaskpaneAction = "scan" | "read-selection";

export interface TaskpaneNavigation {
  target: TaskpaneTarget;
  action?: TaskpaneAction;
}

let pending: TaskpaneNavigation | null = null;
const listeners = new Set<(navigation: TaskpaneNavigation) => void>();

/** Send the pane to a page, now if it is mounted and otherwise when it is. */
export function setTaskpaneTarget(target: TaskpaneTarget, action?: TaskpaneAction): void {
  const navigation = action === undefined ? { target } : { target, action };
  if (listeners.size === 0) {
    pending = navigation;
    return;
  }
  listeners.forEach((listener) => listener(navigation));
}

/** Take the request that was made before the pane was mounted, if there is one. */
export function consumeTaskpaneTarget(): TaskpaneNavigation | null {
  const navigation = pending;
  pending = null;
  return navigation;
}

/** Hear each request made while the pane is mounted. Returns the way to stop. */
export function subscribeToTaskpaneTarget(
  listener: (navigation: TaskpaneNavigation) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
