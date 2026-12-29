/**
 * Hears that the document may have changed.
 *
 * Two of Word's signals are used together, because neither is enough alone:
 *
 * - The paragraph events (WordApi 1.6) report edits by typing, Undo, script or a co-author.
 * - The cursor event also exists in older versions. Word for Windows can accept the
 *   subscription and then send nothing, which left an old result on screen (ADR-0201).
 *
 * Neither says that the text differs, so the caller compares it before reviewing again.
 */
import { runInWord } from "../shared/office/officeHelpers";
import { supportsRequirementSet } from "../shared/office/requirements";
import { describeError, logger } from "../shared/utils/logger";
import { noteChange } from "../shared/utils/stepTimer";

const CURSOR_MOVED = "documentSelectionChanged";

interface Registration {
  remove: () => void;
  context: { sync: () => Promise<void> };
}

interface ParagraphEvent {
  add: (handler: () => Promise<void>) => Registration;
}

interface ParagraphEvents {
  onParagraphChanged?: ParagraphEvent;
  onParagraphAdded?: ParagraphEvent;
  onParagraphDeleted?: ParagraphEvent;
}

/** Start listening. Returns the function that stops it. */
export function listenForChanges(onEvent: () => void): () => void {
  const heard = (): void => {
    noteChange();
    onEvent();
  };
  const stopCursor = listenForCursor(heard);
  const stopParagraphs = listenForParagraphs(heard);
  return () => {
    stopCursor();
    stopParagraphs();
  };
}

function listenForCursor(onEvent: () => void): () => void {
  /*
   * `Office.context.document.addHandlerAsync` is on the Document, not on `Office.context`,
   * and is callback-style: it returns `void`, not a promise.
   */
  const office = (globalThis as { Office?: { context?: Office.Context } }).Office;
  const hostDocument = office?.context?.document ?? null;
  if (hostDocument === null || typeof hostDocument.addHandlerAsync !== "function") {
    logger.info("This host exposes no document-selection event");
    return () => undefined;
  }
  let registered = true;
  const handler = (): void => onEvent();
  hostDocument.addHandlerAsync(CURSOR_MOVED, handler, (asyncResult) => {
    if (asyncResult?.status === Office.AsyncResultStatus.Failed) {
      registered = false;
      logger.warn("Word refused the document-selection subscription", {
        verificationResult: "refused",
        refusalCategory: "selection_event_refused",
      });
    }
  });
  return () => {
    if (!registered || typeof hostDocument.removeHandlerAsync !== "function") return;
    registered = false;
    try {
      // Removed by handler reference: this API has no registration id to remove by.
      hostDocument.removeHandlerAsync(CURSOR_MOVED, { handler });
    } catch {
      logger.warn("Word refused to remove the document-selection subscription", {
        verificationResult: "refused",
        refusalCategory: "selection_event_unsubscribe_failed",
      });
    }
  };
}

function listenForParagraphs(onEvent: () => void): () => void {
  if (!supportsRequirementSet(null, "WordApi", "1.6")) return () => undefined;
  let stopped = false;
  let registrations: Registration[] = [];
  const handler = (): Promise<void> => {
    if (!stopped) onEvent();
    return Promise.resolve();
  };

  const removeAll = (): void => {
    const removing = registrations;
    registrations = [];
    const first = removing[0];
    if (first === undefined) return;
    // Word removes a handler only through the request context that added it.
    removing.forEach((registration) => registration.remove());
    first.context.sync().catch((error: unknown) => {
      logger.warn("Word refused to remove the paragraph subscriptions", describeError(error));
    });
  };

  runInWord(async (context) => {
    const events = context.document as unknown as ParagraphEvents;
    registrations = [
      events.onParagraphChanged,
      events.onParagraphAdded,
      events.onParagraphDeleted,
    ].flatMap((event) => (event ? [event.add(handler)] : []));
    await context.sync();
    if (stopped) removeAll();
  }).catch((error: unknown) => {
    registrations = [];
    logger.warn("Word refused the paragraph subscriptions", describeError(error));
  });

  return () => {
    stopped = true;
    removeAll();
  };
}
