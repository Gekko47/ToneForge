/**
 * Thin wrappers around Office.js runtime detection.
 * The actual document access lives in `word/documentReader` so this file
 * stays dependency-free for unit testing.
 *
 * `runInWord` is typed against `Office.Context` (the shared request-context
 * type). Callers that need the Word-specific `Word.RequestContext` should
 * narrow the parameter inside their `runInWord` callback.
 *
 * Word document access must go through `Word.run`. The real Word host exposes
 * `Word.run`; the `Office` namespace has no `run` member.
 */

type HostGlobals = {
  Office?: {
    Context?: Office.Context;
    roamingSettings?: {
      get: (key: string) => unknown;
      set: (key: string, value: unknown) => void;
      saveAsync?: (callback?: (result: unknown) => void) => void;
    };
  };
  Word?: {
    run: <R>(func: (context: Office.Context) => Promise<R>) => Promise<R>;
  };
};

function getOffice(): HostGlobals["Office"] {
  return (globalThis as unknown as HostGlobals).Office;
}

function getWord(): HostGlobals["Word"] {
  return (globalThis as unknown as HostGlobals).Word;
}

export function isOfficeReady(): boolean {
  return typeof getOffice() !== "undefined";
}

/** What the author reads when there is no Word behind the pane. */
export const NOT_IN_WORD = "Open ToneForge from the ribbon in Word to check a document.";

export function ensureOfficeReady(): void {
  if (!isOfficeReady()) {
    throw new Error(NOT_IN_WORD);
  }
}

export async function runInWord<T>(func: (context: Office.Context) => Promise<T>): Promise<T> {
  ensureOfficeReady();
  const wordRun = getWord()?.run;
  if (typeof wordRun === "function") return wordRun(func);
  throw new Error(NOT_IN_WORD);
}

export function context(): Office.Context | null {
  return getOffice()?.Context ?? null;
}
