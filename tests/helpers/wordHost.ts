/**
 * Shared Word host double built on Microsoft's `office-addin-mock`.
 *
 * `OfficeMockObject` supplies the Office.js load/sync contract: reading a
 * client property before `load(...)` + `sync()` returns the mock's
 * "property was not loaded"/"context.sync() was not called" sentinel, and only
 * after both does the seeded value become readable. That is the behaviour the
 * default host and migrated boundary suites need, because a permissive shared
 * double is what let ADR-0100's variadic `load` ship.
 *
 * Deliberate metadata bypass: `OfficeMockObject` also wraps non-client metadata
 * in a load-gated child mock, so `context.host` and `document.id` are stripped
 * from the seeded model and reattached as plain values. Production reads both
 * without a `load` (`capabilityProbe` reads `context.host`; `documentReader` and
 * `selectionScope` read `document.id` as stable identity). These are the only
 * bypassed keys; every other seeded client property remains load-gated.
 * `document.id` is not independently host-verified — this records production's
 * existing read path, not a real-Word contract.
 *
 * Known `OfficeMockObject` limitation: `populate` treats arrays as raw values
 * (`lib/officeMockObject.js`: `Array.isArray` skips child-mock population), so
 * scalar fields inside collection items (for example
 * `paragraphs.items[].text` / `.style`) are not load-gated once the array is
 * loaded. The migrated `tests/unit/word/protectionApply.test.ts` suite
 * therefore still seeds a paragraph with `load: vi.fn()` and remains on the
 * `tests/unit/architecture/variadicLoadGuard.test.ts` permissive-double
 * allowlist. Migration is incremental: the default setup host
 * (`tests/setup.ts`), `tests/unit/word/protectionApply.test.ts`, and
 * `tests/unit/word/rangeResolution.test.ts` use this helper/OfficeMockObject;
 * suites updated only to `Word.run` and still using custom doubles include
 * `tests/integration/reformatOrchestrator.test.ts`,
 * `tests/integration/semanticReviewApply.test.ts`,
 * `tests/unit/changes/hardening.test.ts`,
 * `tests/unit/shared/office/officeHelpers.test.ts`,
 * `tests/unit/taskpane/findingNavigation.test.ts`,
 * `tests/unit/word/analysisAcquisitionCoordinates.test.ts`,
 * `tests/unit/word/analysisAcquisitionDegradedScope.test.ts`,
 * `tests/unit/word/analysisAcquisitionStructuralScopes.test.ts`,
 * `tests/unit/word/capabilityProbe.test.ts`,
 * `tests/unit/word/documentObserver.test.ts`,
 * `tests/unit/word/documentReader.test.ts`,
 * `tests/unit/word/formattingReader.test.ts`,
 * `tests/unit/word/officeLoadContract.test.ts`,
 * `tests/unit/word/revisionAdapter.apply.test.ts`,
 * `tests/unit/word/revisionAdapter.test.ts`,
 * `tests/unit/word/revisionInspection.test.ts`,
 * `tests/unit/word/selectionScope.test.ts`,
 * `tests/unit/word/sourceLocator.test.ts`, and
 * `tests/unit/word/structuredSnapshot.test.ts`. Other suites (for example
 * `tests/unit/analysis/analysisContext.test.ts`) also still build custom
 * doubles.
 *
 * The helper deliberately does not expose `Office.run`: the real host has no
 * such member, and production routes through `Word.run` only. `Office` keeps
 * the non-run members the add-in reads (enums, roamingSettings, optional
 * context), while `Word` exposes `run` plus the Word enums `OfficeMockObject`
 * does not synthesise itself. `options.office` cannot reintroduce `run` (it is
 * disallowed in the option type and stripped at runtime), and `Word.run` is
 * always the helper's own.
 */

import { OfficeMockObject } from "office-addin-mock";

/** The host argument `office-addin-mock` expects (its `OfficeApp` enum value). */
const WORD_HOST = "word" as unknown as ConstructorParameters<typeof OfficeMockObject>[1];

export type HostRecord = Record<string, unknown>;

export type WordRun = <R>(func: (context: Office.Context) => Promise<R>) => Promise<R>;

export interface OfficeHostGlobal {
  roamingSettings: {
    get: (key: string) => unknown;
    set: (key: string, value: unknown) => void;
    remove?: (key: string) => void;
    saveAsync?: (callback?: (result: unknown) => void) => void;
  };
  InsertBreakBehavior: Record<string, number>;
  AsyncResultStatus?: Record<string, number>;
  [key: string]: unknown;
}

export interface WordHostGlobal {
  run: WordRun;
  BreakType: Record<string, number>;
  InsertLocation: Record<string, number>;
  [key: string]: unknown;
}

export interface WordHost {
  /** The context object passed to every `Word.run` callback (an `OfficeMockObject`). */
  readonly context: Office.Context;
  /** The underlying `OfficeMockObject`, exposed for contract assertions. */
  readonly mock: OfficeMockObject;
  /** Office namespace members; never contains `run`. */
  readonly Office: OfficeHostGlobal;
  /** Word namespace members, including `run` backed by the context mock. */
  readonly Word: WordHostGlobal;
}

export interface OfficeGlobalOverrides {
  /** `Office.run` does not exist on the real host; the option cannot reintroduce it. */
  run?: never;
  [key: string]: unknown;
}

export interface WordGlobalOverrides {
  /** `Word.run` is always the helper's own and cannot be overridden. */
  run?: never;
  [key: string]: unknown;
}

export interface WordHostOptions {
  /** Seed for the `Word.RequestContext` model. Omitted uses the default empty document. */
  context?: HostRecord;
  /** Extra `Office` global members; `run` is disallowed and stripped at runtime. */
  office?: OfficeGlobalOverrides;
  /** Extra `Word` global members; `run` is always the helper's own. */
  word?: WordGlobalOverrides;
}

export interface HostGlobalsSnapshot {
  readonly Office: unknown;
  readonly Word: unknown;
}

const INSERT_BREAK_BEHAVIOR = { Paragraph: 0, LineBreak: 1, PageBreak: 2 };
const BREAK_TYPE = { NextParagraph: 0, LineBreak: 1, PageBreak: 2 };
const INSERT_LOCATION = { Before: 0, After: 1, Start: 2, End: 3, Replace: 4 };
const ASYNC_RESULT_STATUS = { Succeeded: 0, Failed: 1 };

function createRangeModel(): HostRecord {
  return {
    text: "",
    insertText: function (this: unknown) {
      return this;
    },
    insertBreak: function () {
      return undefined;
    },
    insertedParagraph: { format: {} },
    insertParagraph: function (this: HostRecord) {
      return this.insertedParagraph;
    },
    paragraphs: { items: [] },
    font: { name: "", size: 0, color: "", set: function () {} },
    // Range.paragraphFormat is real; Paragraph.paragraphFormat is not (ADR-0084).
    paragraphFormat: { set: function () {} },
    listFormat: { set: function () {} },
    style: "",
    set: function (this: unknown) {
      return this;
    },
  };
}

function createSelectionModel(): HostRecord {
  const selection = createRangeModel();
  // The previous setup double had no selection.getRange; keep that shape so
  // probes that treat it as unavailable stay truthful in the default host.
  delete selection.paragraphFormat;
  delete selection.listFormat;
  delete selection.style;
  delete selection.set;
  return selection;
}

function createDefaultContextModel(): HostRecord {
  return {
    host: { name: "Word", version: "16.0" },
    document: {
      body: {
        text: "",
        paragraphs: { items: [] },
        range: createRangeModel(),
        getRange: function (this: HostRecord) {
          return this.range;
        },
      },
      selection: createSelectionModel(),
      getSelection: function (this: HostRecord) {
        return this.selection;
      },
      styles: { name: "", items: [] },
    },
  };
}

/**
 * `OfficeMockObject` wraps every plain object in a load-gated child mock,
 * including non-client metadata such as `context.host` and `document.id`, which
 * production reads without a load (`capabilityProbe` reads `context.host`;
 * `documentReader` and `selectionScope` read `document.id`). Strip only those
 * two keys and reattach them as plain values on the context mock after
 * construction. `document.id` is not independently host-verified: this pins
 * production's existing read path, not a real-Word contract.
 */
function extractPlainMetadata(model: HostRecord): {
  sanitized: HostRecord;
  host: unknown;
  documentId: unknown;
  hasDocumentId: boolean;
} {
  const sanitized: HostRecord = { ...model };
  const host = sanitized.host;
  delete sanitized.host;

  let documentId: unknown;
  let hasDocumentId = false;
  const document = sanitized.document;
  if (document && typeof document === "object" && !Array.isArray(document)) {
    const documentCopy: HostRecord = { ...(document as HostRecord) };
    if ("id" in documentCopy) {
      documentId = documentCopy.id;
      hasDocumentId = true;
      delete documentCopy.id;
    }
    sanitized.document = documentCopy;
  }

  return { sanitized, host, documentId, hasDocumentId };
}

function createRoamingSettings(): OfficeHostGlobal["roamingSettings"] {
  const store = new Map<string, unknown>();
  return {
    get: (key: string) => store.get(key),
    set: (key: string, value: unknown) => {
      store.set(key, value);
    },
    remove: (key: string) => {
      store.delete(key);
    },
    saveAsync: (callback?: (result: unknown) => void) => callback?.(undefined),
  };
}

/**
 * Build the Office/Word host globals and the request context behind `Word.run`.
 */
export function createWordHost(options: WordHostOptions = {}): WordHost {
  const model = options.context ?? createDefaultContextModel();
  const { sanitized, host, documentId, hasDocumentId } = extractPlainMetadata(model);
  const mock = new OfficeMockObject(
    sanitized as unknown as ConstructorParameters<typeof OfficeMockObject>[0],
    WORD_HOST,
  );

  if (host !== undefined) {
    (mock as unknown as HostRecord).host = host;
  }
  if (hasDocumentId) {
    const document = (mock as unknown as HostRecord).document;
    if (document && typeof document === "object") {
      (document as HostRecord).id = documentId;
    }
  }

  const context = mock as unknown as Office.Context;
  const run: WordRun = async (func) => func(context);

  // `run` is stripped defensively even if an untyped caller passes it: the
  // add-in reaches the host through `Word.run` only, and `Office` has no `run`.
  const officeOverrides: HostRecord = { ...(options.office ?? {}) };
  delete officeOverrides.run;
  const Office: OfficeHostGlobal = {
    roamingSettings: createRoamingSettings(),
    InsertBreakBehavior: { ...INSERT_BREAK_BEHAVIOR },
    AsyncResultStatus: { ...ASYNC_RESULT_STATUS },
    ...officeOverrides,
  } as OfficeHostGlobal;

  const wordOverrides: HostRecord = { ...(options.word ?? {}) };
  delete wordOverrides.run;
  const Word: WordHostGlobal = {
    BreakType: { ...BREAK_TYPE },
    InsertLocation: { ...INSERT_LOCATION },
    ...wordOverrides,
    run,
  } as WordHostGlobal;

  return { context, mock, Office, Word };
}

export function captureHostGlobals(): HostGlobalsSnapshot {
  const globals = globalThis as { Office?: unknown; Word?: unknown };
  return { Office: globals.Office, Word: globals.Word };
}

export function restoreHostGlobals(snapshot: HostGlobalsSnapshot): void {
  const globals = globalThis as { Office?: unknown; Word?: unknown };
  if (snapshot.Office === undefined) {
    delete globals.Office;
  } else {
    globals.Office = snapshot.Office;
  }
  if (snapshot.Word === undefined) {
    delete globals.Word;
  } else {
    globals.Word = snapshot.Word;
  }
}

/**
 * Install a host on `globalThis` and return a restore function for
 * `finally`/`afterEach`. The returned function restores the exact prior values.
 */
export function installWordHost(host: WordHost): () => void {
  const previous = captureHostGlobals();
  const globals = globalThis as { Office?: unknown; Word?: unknown };
  globals.Office = host.Office;
  globals.Word = host.Word;
  return () => restoreHostGlobals(previous);
}
