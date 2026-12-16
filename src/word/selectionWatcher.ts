import { logger } from "../shared/utils/logger";

/**
 * Follow the caret, without reading the document on every keystroke.
 *
 * **This is the half of live tracking the Office surface provides.** Word has no
 * document-level selection event, but `Office.context` exposes
 * `documentSelectionChanged` through `addHandlerAsync`. Subscribing to it is what
 * turns "press the button to read the selection" into "the pane already knows
 * where the cursor is" — and it is why the caret path in `selectionScope` is
 * reachable at all without a click.
 *
 * Three things this deliberately does not do:
 *
 * 1. **It does not register per component.** Office registers a handler against
 *    the context, not against a caller, so two subscribers would mean two reads
 *    of the same event. One subscription, one callback, and a second `watch` call
 *    replaces the callback rather than adding one.
 * 2. **It does not read on every event.** The host fires this on each caret
 *    movement, including every keystroke, and each read is a `context.sync()`
 *    round trip against the host. The callback is debounced, so typing produces
 *    one read when the user stops rather than one per character.
 * 3. **It does not pretend the event exists.** `watchDocumentSelection` returns
 *    whether it could subscribe, so a caller can fall back to press-to-read and a
 *    host without the event degrades to today's behaviour instead of breaking.
 *
 * ADR-0094 recorded whether a Word host actually fires this as an open question.
 * It is still an open question **about the host**; what is not open any more is
 * what this repository does either way.
 */

/** The event type, as Office spells it. */
const DOCUMENT_SELECTION_CHANGED = "documentSelectionChanged";

/**
 * Long enough that typing a sentence produces one read, short enough that moving
 * the cursor between two paragraphs feels immediate.
 */
const DEFAULT_DEBOUNCE_MS = 250;

let registered: {
  context: Office.Document;
  handler: () => void;
} | null = null;

let pending: ReturnType<typeof setTimeout> | null = null;
let notify: (() => void) | null = null;

export interface WatchOptions {
  /** Overridable so a test does not have to wait a real quarter second. */
  debounceMs?: number;
}

/**
 * Subscribe, or re-point the subscription at a new callback.
 *
 * Returns `false` when the host exposes no way to subscribe, or refuses. Both are
 * ordinary answers, not errors: the caller keeps its manual control either way.
 */
export async function watchDocumentSelection(
  onChanged: () => void,
  options: WatchOptions = {},
): Promise<boolean> {
  const context = currentContext();
  if (context === null || typeof context.addHandlerAsync !== "function") {
    /*
     * `info`, not `warn`, and this is the whole change.
     *
     * It logged at `warn` on the reasoning that a refusal should always name
     * itself \u2014 a rule that is right for a *loss* and wrong here. Nothing is lost:
     * this host has no selection event, the pane reads on demand instead, and the
     * page says so to the user in as many words. The caller is handed `false` and
     * handles it by design.
     *
     * A warning is read as "something is wrong", and a user whose host has no
     * `documentSelectionChanged` has nothing wrong \u2014 a documented consequence of
     * ADR-0103, which left the host question open precisely so a build would not
     * assume either way. Logging the designed path as a fault every time Semantic
     * Review mounts puts noise where the user looks for errors, and buries the
     * refusals that are refusals.
     */
    logger.info("This host exposes no document-selection event, so the pane reads on demand");
    return false;
  }

  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;

  // Re-pointing an existing subscription, rather than adding a second one.
  if (registered !== null && registered.context === context) {
    notify = onChanged;
    return true;
  }

  const handler = (): void => {
    if (pending !== null) clearTimeout(pending);
    pending = setTimeout(() => {
      pending = null;
      notify?.();
    }, debounceMs);
  };

  /*
   * `addHandlerAsync` is callback-style and returns `void` — there is no
   * registration id to keep. Removal is by handler reference. The returned
   * promise resolves only when the host's callback reports success, so a
   * refused subscription cannot be reported as `true` before the refusal
   * arrives.
   */
  const addHandler = context.addHandlerAsync;
  const hostDocument = context;
  registered = { context, handler };
  notify = onChanged;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (value: boolean): void => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const refuse = (): void => {
      registered = null;
      notify = null;
      logger.warn("Word refused the document-selection subscription", {
        verificationResult: "refused",
        refusalCategory: "selection_event_refused",
      });
      finish(false);
    };
    try {
      const maybePromise = addHandler.call(
        hostDocument,
        DOCUMENT_SELECTION_CHANGED,
        handler,
        (asyncResult) => {
          if (isFailedAsyncResult(asyncResult)) {
            refuse();
            return;
          }
          finish(true);
        },
      ) as unknown;
      if (maybePromise && typeof (maybePromise as PromiseLike<unknown>).then === "function") {
        (maybePromise as PromiseLike<unknown>).then(undefined, () => {
          refuse();
        });
      }
    } catch {
      refuse();
    }
  });
}

/**
 * Subscribe a listener to host selection moves without taking over the live
 * caret-tracking subscription.
 *
 * Semantic Review owns `watchDocumentSelection` for caret reads. The navigation
 * guard also needs to know that the user moved the host selection, so this
 * registers its own handler and returns a disposer that removes only that
 * handler. A host without the event simply gets a no-op disposer.
 */
export async function subscribeToHostMoves(onMoved: () => void): Promise<() => Promise<void>> {
  const context = currentContext();
  const addHandler = context?.addHandlerAsync;
  if (context === null || typeof addHandler !== "function") {
    return async () => undefined;
  }
  const handler = (): void => onMoved();
  let registered = false;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      const maybePromise = addHandler.call(
        context,
        DOCUMENT_SELECTION_CHANGED,
        handler,
        (asyncResult) => {
          if (isFailedAsyncResult(asyncResult)) {
            registered = false;
            finish();
            return;
          }
          registered = true;
          finish();
        },
      ) as unknown;
      if (maybePromise && typeof (maybePromise as PromiseLike<unknown>).then === "function") {
        (maybePromise as PromiseLike<unknown>).then(undefined, () => {
          registered = false;
          finish();
        });
      }
    } catch {
      registered = false;
      finish();
    }
  });
  if (!registered) return async () => undefined;
  const removeHandler = context.removeHandlerAsync;
  return async () => {
    if (typeof removeHandler !== "function") {
      logger.warn(
        "This host cannot remove a document-selection handler, so one may outlive the pane",
        {
          verificationResult: "unavailable",
          refusalCategory: "selection_event_unsubscribable",
        },
      );
      return;
    }
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        resolve();
      };
      try {
        const maybePromise = removeHandler.call(
          context,
          DOCUMENT_SELECTION_CHANGED,
          { handler },
          (asyncResult) => {
            if (isFailedAsyncResult(asyncResult)) {
              logger.warn("Word refused to remove the document-selection subscription", {
                verificationResult: "refused",
                refusalCategory: "selection_event_unsubscribe_failed",
              });
            }
            finish();
          },
        ) as unknown;
        if (maybePromise && typeof (maybePromise as PromiseLike<unknown>).then === "function") {
          (maybePromise as PromiseLike<unknown>).then(
            () => finish(),
            () => finish(),
          );
        }
      } catch {
        finish();
      }
    });
  };
}

/**
 * Unsubscribe, and drop any debounce still in flight.
 *
 * The pending timer is cleared as well as the handler: a pane unmounting with a
 * read already scheduled would call back into a component that is gone.
 */
export async function stopWatchingDocumentSelection(): Promise<void> {
  if (pending !== null) {
    clearTimeout(pending);
    pending = null;
  }
  notify = null;

  const active = registered;
  registered = null;
  if (active === null) return;

  if (typeof active.context.removeHandlerAsync !== "function") {
    /*
     * A host that subscribes but cannot unsubscribe. The handler then outlives the
     * page that made it, so every later caret move calls back into a component
     * that is gone. There is nothing to do about it and nowhere for the user to
     * go, so it is stated rather than left silent: a leak nobody can see is the
     * one thing the refusal categories exist to prevent.
     */
    logger.warn(
      "This host cannot remove a document-selection handler, so one may outlive the pane",
      {
        verificationResult: "unavailable",
        refusalCategory: "selection_event_unsubscribable",
      },
    );
    return;
  }

  const removeHandler = active.context.removeHandlerAsync;
  const hostDocument = active.context;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const refuse = (): void => {
      // Unsubscribing is cleanup on a host that may already be tearing down.
      // There is nothing the user can do about a failure here, so it is logged
      // and the promise still resolves: an unmount must not reject.
      logger.warn("Word refused to remove the document-selection subscription", {
        verificationResult: "refused",
        refusalCategory: "selection_event_unsubscribe_failed",
      });
      finish();
    };
    try {
      const maybePromise = removeHandler.call(
        hostDocument,
        DOCUMENT_SELECTION_CHANGED,
        { handler: active.handler },
        (asyncResult) => {
          if (isFailedAsyncResult(asyncResult)) refuse();
          else finish();
        },
      ) as unknown;
      if (maybePromise && typeof (maybePromise as PromiseLike<unknown>).then === "function") {
        (maybePromise as PromiseLike<unknown>).then(
          () => finish(),
          () => refuse(),
        );
      }
    } catch {
      refuse();
    }
  });
}

/** Whether this module currently holds a subscription. */
export function isWatchingDocumentSelection(): boolean {
  return registered !== null;
}

function isFailedAsyncResult(result: unknown): boolean {
  /*
   * `Office.AsyncResultStatus` is present in a real host and absent in some
   * unit doubles; the enum's `Failed` value is 1 in the declaration.
   */
  const failed =
    (globalThis as { Office?: { AsyncResultStatus?: { Failed?: number } } }).Office
      ?.AsyncResultStatus?.Failed ?? 1;
  return (result as { status?: number } | undefined)?.status === failed;
}

/**
 * The Office context, or `null` when Office is absent.
 *
 * `globalThis.Office` rather than a bare `Office`, because "there is no runtime
 * here" is an answer this function has to give rather than throw on: the task
 * pane and the Office runtime are different processes' worth of code paths, and
 * unit tests run with no Office at all.
 */
function currentContext(): Office.Document | null {
  /*
   * The Document object, not `Office.context`. The selection-changed event is
   * registered with `Office.context.document.addHandlerAsync`; `Office.context`
   * has no `addHandlerAsync`, so this read as "no event" and never subscribed.
   */
  const office = (globalThis as { Office?: { context?: Office.Context } }).Office;
  return office?.context?.document ?? null;
}
