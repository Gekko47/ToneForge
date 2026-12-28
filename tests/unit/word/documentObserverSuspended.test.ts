/**
 * A suspended observer signals a change and runs no review of its own, so an
 * open review page is the only reader of the document (findings UX R1).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDocumentObserver } from "../../../src/word/documentObserver";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";

function setOfficeDouble(double: Record<string, unknown>): void {
  const { run, ...officeMembers } = double;
  (globalThis as { Office?: unknown }).Office = officeMembers;
  if (typeof run === "function") {
    (globalThis as { Word?: unknown }).Word = {
      run,
      BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
      InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
    };
  }
}

vi.mock("../../../src/analysis/coverage", () => ({
  buildCoverage: vi.fn().mockReturnValue({
    runId: "test",
    counts: [],
    processedCharacterCount: 0,
    revisedCharacterCount: 0,
    excluded: [],
    unprocessed: [],
    complete: true,
  }),
}));

function makeProfile() {
  return createEmptyProfile("Test Profile");
}

const body = { text: "hello -- world" };
/* Takes one argument, as the host does. */
const load = vi.fn((properties?: string | string[]) => properties);

function mockOffice() {
  const addHandlerAsync = vi.fn((_eventType: string, _callback: () => void) =>
    Promise.resolve({ value: { id: "handler-1" } }),
  );
  const removeHandlerAsync = vi.fn((_eventType: string, _options?: { id?: string }) =>
    Promise.resolve(),
  );
  setOfficeDouble({
    context: {
      document: {
        addHandlerAsync,
        removeHandlerAsync,
      },
    },
    run: <T>(func: (context: unknown) => Promise<T>) =>
      func({
        document: {
          body: {
            get text() {
              return body.text;
            },
            load,
            paragraphs: { load, items: [] },
            getRange: vi.fn(() => ({
              text: "",
              insertText: vi.fn(),
              insertBreak: vi.fn(),
              insertParagraph: vi.fn(() => ({ format: {}, load })),
              paragraphs: { load, items: [] },
              font: { name: "", size: 0, color: "", load },
              load,
            })),
          },
          selection: {
            text: "",
            insertText: vi.fn(),
            insertBreak: vi.fn(),
            insertParagraph: vi.fn(() => ({ format: {}, load })),
            paragraphs: { load, items: [] },
            font: { name: "", size: 0, color: "", load },
            load,
          },
          getSelection: vi.fn(() => ({
            text: "",
            insertText: vi.fn(),
            insertBreak: vi.fn(),
            insertParagraph: vi.fn(() => ({ format: {}, load })),
            paragraphs: { load, items: [] },
            font: { name: "", size: 0, color: "", load },
            load,
          })),
          styles: { name: "", load, items: [] },
        },
        host: { name: "Word", version: "16.0" },
        sync: vi.fn(),
      }),
    roamingSettings: {
      get: vi.fn(),
      set: vi.fn(),
      saveAsync: vi.fn((cb?: (result: unknown) => void) => {
        if (cb) cb(undefined);
      }),
    },
    InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
    BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
    InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
  });
  return { addHandlerAsync, removeHandlerAsync };
}

describe("a suspended document observer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    body.text = "hello -- world";
    mockOffice();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function start() {
    const onStatus = vi.fn();
    const changed = vi.fn();
    const observer = createDocumentObserver({ debounceMs: 20, onStatus, profile: makeProfile() });
    return { observer, onStatus, changed };
  }

  it("runs no review, and stays quiet until the text moves", async () => {
    const { observer, onStatus, changed } = start();
    observer.setReviewSuspended(changed);
    observer.startObserver();
    observer.onDocumentChanged();
    await vi.runAllTimersAsync();
    observer.onDocumentChanged();
    await vi.runAllTimersAsync();

    expect(onStatus).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();

    body.text = "hello -- there";
    observer.onDocumentChanged();
    await vi.runAllTimersAsync();

    expect(changed).toHaveBeenCalledTimes(1);
    expect(onStatus).not.toHaveBeenCalled();
    observer.stopObserver();
  });

  it("reports the first words put into a document that opened blank", async () => {
    const { observer, changed } = start();
    body.text = "";
    observer.setReviewSuspended(changed);
    observer.startObserver();
    await vi.runAllTimersAsync();
    observer.onDocumentChanged();
    await vi.runAllTimersAsync();
    expect(changed).not.toHaveBeenCalled();

    body.text = "hello -- there";
    observer.onDocumentChanged();
    await vi.runAllTimersAsync();

    expect(changed).toHaveBeenCalledTimes(1);
    observer.stopObserver();
  });

  it("reviews again once resumed", async () => {
    const { observer, onStatus, changed } = start();
    observer.startObserver();
    observer.setReviewSuspended(changed);
    await vi.runAllTimersAsync();
    onStatus.mockClear();

    body.text = "hello -- there";
    observer.setReviewSuspended(null);
    await vi.runAllTimersAsync();

    expect(onStatus).toHaveBeenCalled();
    observer.stopObserver();
  });
});
