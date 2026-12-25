/**
 * Stage 01 hard gate: probe Word capabilities BEFORE building the reformatter.
 * Exposes a single, testable probe that the rest of the codebase depends on.
 *
 * Non-destructive: probes inspect the host object model without mutating the
 * user's document. No `insertText`, `insertParagraph`, or `insertBreak`
 * mutations are performed, so the probe can be run freely inside Word without
 * polluting the user's document.
 *
 * Truthfulness: every probe returns the actual result from the host callback.
 * Failures are caught and recorded as `false` so the add-in can degrade
 * gracefully. No probe silently reports `true` when the host did not confirm.
 */

import { runInWord } from "../shared/office/officeHelpers";
import { getCachedHostInfo } from "../shared/office/hostInfo";
import { supportsWordApiDesktop14 } from "../shared/office/requirements";
import { resolveBreakEnums } from "./breakEnums";
import { probeReadCapabilities, type ReadCapabilities } from "./readCapabilities";
// A direct type-only import, not the `analysis` barrel: the barrel re-exports
// modules that reach back toward this boundary, and a type import should not be
// able to introduce a cycle.
import type { AnalysisCapabilities } from "../analysis/analysisContext";

export interface WordCapabilities extends ReadCapabilities {
  supportsInsertText: boolean;
  supportsReplaceText: boolean;
  supportsInsertParagraph: boolean;
  supportsInsertBreak: boolean;
  supportsStyles: boolean;
  supportsParagraphFormat: boolean;
  supportsCharacterFormat: boolean;
  supportsResetCharacterFormatting: boolean;
  supportsListLevel: boolean;
  supportsRevisions: boolean;
  supportsSelection: boolean;
  /**
   * Whether this host can replace a *character* range — `Range.set({ start, end })`.
   *
   * `Range.set` is WordApiDesktop 1.4 and is absent on Word on the web, while
   * `Paragraph.getRange("Whole")` is WordApi 1.3 \u2014 not 1.1, as this comment and
   * ADR-0103 both claimed; see ADR-0105. So a whole
   * paragraph can be rewritten on any host and part of one cannot. Probed
   * rather than assumed: the apply path already calls
   * `supportsRangedReplacement()` at write time and refuses with a stated reason
   * when the answer is no, and Troubleshooting cannot explain that refusal
   * without knowing it beforehand.
   *
   * Asked of `requirements.isSetSupported("WordApiDesktop", "1.4")` rather than of
   * the presence of the method, because desktop Word exposes `Range.set` on hosts
   * whose requirement set does not include 1.4.
   *
   * Live Desktop Word (Word 16.0.20625.20232, 2026-12-18 agent-assisted
   * diagnostics) omits `requirements` from the `Word.run` request context but
   * exposes the requirement set on global `Office.context.requirements`; the
   * probe checks the request context first and falls back to the global host
   * requirement set, never to the method alone.
   */
  supportsRangedReplacement: boolean;
  supportsParagraphResolution: boolean;
  supportsHighlight: boolean;
  /**
   * Whether `Office.contextMenu.requestUpdate` is reachable at runtime.
   *
   * Named for what it tests, and only what it tests. This says the runtime API
   * exists; it cannot say that Word installed the entries the manifest declares,
   * nor that the host rendered them. Those are separate facts with separate
   * causes — a sideloaded add-in can be missing the manifest, and a compliant
   * host can still hide an entry — and a probe that claimed them would report
   * "the menu works" from having looked at one property. Menu availability is
   * a Word-host question and is verified in Word, not here.
   */
  supportsContextMenuApi: boolean;
  /** Whether `Office.ribbon.requestUpdate` is reachable (RibbonApi 1.1). */
  supportsRibbonUpdate: boolean;
  /** Whether `document.tables` is reachable and iterable. Spec §8.3. */
  supportsTables: boolean;
  /** Whether `document.sections[i].headers` is reachable. Spec §8.4. */
  supportsHeadersFooters: boolean;
  /** Whether `document.sections` is reachable. Spec §8.5. */
  supportsSections: boolean;
  /**
   * Whether `Body.getTrackedChanges()` (WordApi 1.6) is reachable.
   *
   * This is the canonical way to inspect revisions — it gives author, date,
   * text, type, and range for each tracked change. Probed rather than assumed
   * because the requirement-set member does not exist on older hosts; the
   * inspector degrades to a stated refusal when it is absent.
   *
   * Optional: absent means "not probed", which the adapter treats as false.
   */
  supportsTrackedChangeInspection?: boolean;
  /**
   * Whether `Range.insertOoxml(ooxml, insertLocation)` (WordApi 1.1) is
   * reachable.
   *
   * This is the canonical way to author a tracked revision under the
   * ToneForge name — the markup carries w:author, w:date, w:id. Probed
   * rather than assumed because the requirement-set member does not exist
   * on older hosts; the adapter falls back to plain insertText when absent.
   *
   * Optional: absent means "not probed", which the adapter treats as false.
   */
  supportsInsertOoxml?: boolean;
  hostName: "Word" | "Excel" | "PowerPoint" | "unknown";
  hostVersion: string | null;
}

/**
 * Narrow a probe result to the shape the analysis layer consumes.
 *
 * The two differ by `supportsRibbonUpdate`, a ribbon concern, and by the read
 * flags. Declaring the narrowing here makes adding a capability deliberate.
 *
 * The alternative was worse in practice. Callers that had no probe result built
 * the object by hand, and the hand-built copy they wrote was all-false — so a
 * caller with no capabilities claimed to describe a host that supports nothing,
 * and every property it gated on was reported as unsupported.
 */
export function toAnalysisCapabilities(capabilities: WordCapabilities): AnalysisCapabilities {
  return {
    supportsInsertText: capabilities.supportsInsertText,
    supportsReplaceText: capabilities.supportsReplaceText,
    supportsInsertParagraph: capabilities.supportsInsertParagraph,
    supportsInsertBreak: capabilities.supportsInsertBreak,
    // The analysis side only reads, so a read flag wins over the write probe.
    supportsStyles: capabilities.supportsStyleRead ?? capabilities.supportsStyles,
    supportsParagraphFormat:
      capabilities.supportsParagraphFormatRead ?? capabilities.supportsParagraphFormat,
    supportsCharacterFormat: capabilities.supportsCharacterFormat,
    supportsResetCharacterFormatting: capabilities.supportsResetCharacterFormatting,
    supportsListLevel: capabilities.supportsListLevel,
    supportsRevisions: capabilities.supportsRevisions,
    supportsSelection: capabilities.supportsSelection,
    supportsRangedReplacement: capabilities.supportsRangedReplacement,
    supportsParagraphResolution: capabilities.supportsParagraphResolution,
    supportsHighlight: capabilities.supportsHighlight,
    supportsContextMenuApi: capabilities.supportsContextMenuApi,
    supportsTables: capabilities.supportsTables,
    supportsHeadersFooters: capabilities.supportsHeadersFooters,
    supportsSections: capabilities.supportsSections,
    supportsTrackedChangeInspection: capabilities.supportsTrackedChangeInspection ?? false,
    supportsInsertOoxml: capabilities.supportsInsertOoxml ?? false,
    hostName: capabilities.hostName,
    hostVersion: capabilities.hostVersion,
  };
}

/**
 * The all-false host.
 *
 * A probe that fails returns this, and a caller with no probe result at all must
 * build it by hand — so this is the shape every hand-built copy has to match. A
 * capability missing here would be `undefined` in a hand-built copy, which is
 * neither `true` nor `false`, and every `=== false` comparison in the codebase
 * would silently pass.
 */
const DEFAULT_CAPABILITIES: WordCapabilities = {
  supportsInsertText: false,
  supportsReplaceText: false,
  supportsInsertParagraph: false,
  supportsInsertBreak: false,
  supportsStyles: false,
  supportsParagraphFormat: false,
  supportsCharacterFormat: false,
  supportsResetCharacterFormatting: false,
  supportsListLevel: false,
  supportsRevisions: false,
  supportsSelection: false,
  supportsRangedReplacement: false,
  supportsParagraphResolution: false,
  supportsHighlight: false,
  supportsContextMenuApi: false,
  supportsRibbonUpdate: false,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  supportsTrackedChangeInspection: false,
  supportsInsertOoxml: false,
  hostName: "unknown",
  hostVersion: null,
};

/**
 * Probe the host by inspecting the object model. Failures are caught and
 * recorded as `false` so the add-in can degrade gracefully.
 */
export async function probeWordCapabilities(): Promise<WordCapabilities> {
  const caps: WordCapabilities = { ...DEFAULT_CAPABILITIES };

  try {
    const ctx = await runInWord(async (context) => {
      const host = readHostFields((context as unknown as { host?: unknown }).host);
      return {
        hostName: host.name,
        hostVersion: host.version,
      };
    });
    // Word.RequestContext does not reliably carry host identity in the real
    // host, and live Word exposes `Office.context.host` as the HostType string
    // with the build on `Office.context.diagnostics.version`. Prefer the
    // request context when present, then the authoritative `Office.onReady`
    // identity cached at startup, then the global Office.context shapes.
    const cached = getCachedHostInfo();
    const globalContext = readGlobalOfficeContext();
    const globalHost = readHostFields(globalContext?.host);
    const hostName = ctx?.hostName ?? nonEmptyString(cached?.host) ?? globalHost.name ?? null;
    caps.hostName = normalizeHostName(hostName);
    caps.hostVersion =
      ctx?.hostVersion ?? globalHost.version ?? globalContext?.diagnosticsVersion ?? null;
  } catch {
    const cached = getCachedHostInfo();
    const globalContext = readGlobalOfficeContext();
    const globalHost = readHostFields(globalContext?.host);
    const hostName = nonEmptyString(cached?.host) ?? globalHost.name ?? null;
    if (hostName !== null) {
      caps.hostName = normalizeHostName(hostName);
    }
    caps.hostVersion = globalHost.version ?? globalContext?.diagnosticsVersion ?? null;
    return caps;
  }

  // The Word JS API exposes a single `Range.insertText(text, insertLocation)`
  // method. "Insert" text uses modes Start/End/Before/After; "replace" text
  // uses the same method with the "Replace" mode. There is no separate
  // `replaceText` method, so both capabilities derive from one probe.
  const insertTextResult = await runInWordSafe(async (context) => {
    const range = getProbeRange(context);
    return range !== null && hasMethod(range, "insertText");
  });
  caps.supportsInsertText = insertTextResult;
  caps.supportsReplaceText = insertTextResult;

  const probes: Array<[keyof WordCapabilities, () => Promise<boolean>]> = [
    [
      "supportsInsertParagraph",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range, "insertParagraph");
        });
        return result === true;
      },
    ],
    [
      "supportsInsertBreak",
      async () => {
        const result = await runInWordSafe(async (context) => {
          return hasInsertBreakMethod(context) && hasWordBreakSupport();
        });
        return result === true;
      },
    ],
    [
      "supportsStyles",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const styles = context.document.styles;
          if (!styles || typeof styles.load !== "function") return false;
          styles.load("name");
          await context.sync();
          const stylesView = styles as unknown as {
            items?: unknown[];
            getByNameOrNullObject?: unknown;
          };
          if (Array.isArray(stylesView.items) && stylesView.items.length > 0) {
            return true;
          }
          // Fallback signal: an empty items array after load may be a
          // load-semantics quirk rather than absence of the styles API.
          // A named-style lookup method proves the API surface exists, which
          // is all `range.style = name` (applyStyle) needs. Live Desktop Word
          // reported false here on 2026-09-22, so this path still needs a
          // live re-probe before it can be trusted.
          return typeof stylesView.getByNameOrNullObject === "function";
        });
        return result === true;
      },
    ],
    [
      "supportsParagraphFormat",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range.paragraphFormat, "set");
        });
        return result === true;
      },
    ],
    [
      "supportsCharacterFormat",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range.font, "set");
        });
        return result === true;
      },
    ],
    [
      "supportsResetCharacterFormatting",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range.font, "reset");
        });
        return result === true;
      },
    ],
    [
      "supportsListLevel",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range.listFormat, "set");
        });
        return result === true;
      },
    ],
    [
      "supportsRevisions",
      async () => {
        const result = await runInWordSafe(async (context) => {
          // There is no `document.trackedChanges` property in the Word
          // JavaScript API (the read API is `body.getTrackedChanges()`,
          // WordApi 1.6), so manageability is probed through the tracking
          // mode properties instead. A working Track Changes toggle in the
          // Word UI does NOT imply these APIs exist: the UI reflects native
          // host state, while the API requires WordApi 1.4
          // (`Document.changeTrackingMode`: "Off" | "TrackAll" |
          // "TrackMineOnly") or WordApiDesktop 1.4 (`Document.trackRevisions`).
          const doc = context.document as unknown as {
            load?: (props: string) => void;
            changeTrackingMode?: unknown;
            trackRevisions?: unknown;
          };
          if (typeof doc.load !== "function") return false;
          try {
            doc.load("changeTrackingMode");
            await context.sync();
          } catch {
            return false;
          }
          const mode = doc.changeTrackingMode;
          if (mode === "Off" || mode === "TrackAll" || mode === "TrackMineOnly") {
            return true;
          }
          try {
            doc.load("trackRevisions");
            await context.sync();
          } catch {
            return false;
          }
          return typeof doc.trackRevisions === "boolean";
        });
        return result === true;
      },
    ],
    [
      "supportsSelection",
      async () => {
        const result = await runInWordSafe(async (context) => {
          return typeof context.document.getSelection === "function";
        });
        return result === true;
      },
    ],
    [
      "supportsRangedReplacement",
      async () => {
        // The same guarded, non-destructive question `rangeResolution.ts` asks at
        // apply time (ADR-0012: a probe reads the host and writes nothing). Asking
        // it here rather than at refusal time is what lets Troubleshooting say
        // *before* the user presses Apply that this host cannot write part of a
        // paragraph.
        //
        // Asked of the requirement set, not of `Range.set`. Every desktop build
        // exposes that method, so a method probe reports a capability the host does
        // not serve and the refusal then arrives mid-apply instead of before it.
        //
        // Live Word.RequestContext omits `requirements`; the shared helper asks
        // the request context first and falls back to global
        // `Office.context.requirements`, matching the write-time guard.
        const result = await runInWordSafe(async (context) => supportsWordApiDesktop14(context));
        return result === true;
      },
    ],
    [
      "supportsParagraphResolution",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const paragraphs = context.document.body.paragraphs;
          if (!paragraphs || typeof paragraphs.load !== "function") return false;
          paragraphs.load("items");
          await context.sync();
          return Array.isArray(paragraphs.items);
        });
        return result === true;
      },
    ],
    [
      "supportsHighlight",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range, "highlight");
        });
        return result === true;
      },
    ],
    // Tables, headers/footers and sections are read-only inspections of the
    // object model. Each defaults to `false`, so a host that hides the
    // collection makes the corresponding checks refuse to run rather than
    // silently report a clean document.
    //
    // `Word.Body.tables` (WordApi 1.3) and `Word.Document.sections`
    // (WordApi 1.1) are the real entry points. There is no `Section.headers`
    // or `Section.footers` collection: a header or footer is a `Body` reached
    // through `Section.getHeader(type)` / `Section.getFooter(type)`, so the
    // presence of those two methods is the capability.
    [
      "supportsTables",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const body = context.document.body;
          if (!body || typeof body.load !== "function") return false;
          body.load("tables/items");
          await context.sync();
          return Array.isArray(body.tables?.items);
        });
        return result === true;
      },
    ],
    [
      "supportsHeadersFooters",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const sections = context.document.sections;
          if (!sections || typeof sections.load !== "function") return false;
          sections.load("items");
          await context.sync();
          const items = Array.isArray(sections.items) ? sections.items : [];
          return items.every(
            (section) => hasMethod(section, "getHeader") && hasMethod(section, "getFooter"),
          );
        });
        return result === true;
      },
    ],
    [
      "supportsSections",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const sections = context.document.sections;
          if (!sections || typeof sections.load !== "function") return false;
          sections.load("items");
          await context.sync();
          return Array.isArray(sections.items);
        });
        return result === true;
      },
    ],
    [
      "supportsTrackedChangeInspection",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const body = context.document.body;
          return hasMethod(body, "getTrackedChanges");
        });
        return result === true;
      },
    ],
    [
      "supportsInsertOoxml",
      async () => {
        const result = await runInWordSafe(async (context) => {
          const range = getProbeRange(context);
          return range !== null && hasMethod(range, "insertOoxml");
        });
        return result === true;
      },
    ],
  ];

  // Context menus are an Office UI extension point, not a Word document
  // capability. This inspection is non-destructive and stays outside Word.run.
  //
  // The namespace is `Office.contextMenu` — singular. This previously checked
  // `Office.contextMenus` and `Office.ui.contextMenus`, neither of which exists
  // in the Office.js surface, so the probe reported `false` on every host
  // including ones that fully support the feature. A capability probe that
  // always says no is worse than no probe, because callers treat it as evidence.
  //
  // The field is `supportsContextMenuApi` rather than `supportsContextMenu` for
  // the reason on the interface: this establishes the API and nothing beyond it.
  const office = (
    globalThis as {
      Office?: {
        contextMenu?: { requestUpdate?: unknown };
        ribbon?: { requestUpdate?: unknown };
      };
    }
  ).Office;
  caps.supportsContextMenuApi = typeof office?.contextMenu?.requestUpdate === "function";
  caps.supportsRibbonUpdate = typeof office?.ribbon?.requestUpdate === "function";

  for (const [key, probe] of probes) {
    try {
      caps[key] = (await probe()) as never;
    } catch {
      caps[key] = false as never;
    }
  }

  return { ...caps, ...(await probeReadCapabilities()) };
}

/**
 * Run a probe callback inside Word, swallowing host errors and returning
 * `false` instead. Used for capability checks that must never throw out of
 * the probe (see ADR-0012: non-destructive, graceful degradation).
 */
async function runInWordSafe<T>(func: (context: Office.Context) => Promise<T>): Promise<T | false> {
  try {
    return await runInWord(func);
  } catch {
    return false;
  }
}

function getProbeSelection(context: Office.Context): unknown {
  try {
    return context.document.getSelection();
  } catch {
    return null;
  }
}

/**
 * Obtain a probe Range from the current selection without mutating anything.
 * Returns `null` when the host cannot provide a usable Range.
 */
function getProbeRange(context: Office.Context): Office.Range | null {
  try {
    const selection = getProbeSelection(context);
    if (
      selection === null ||
      typeof selection === "undefined" ||
      !hasMethod(selection, "getRange")
    ) {
      return null;
    }
    return (selection as { getRange: (location: string) => Office.Range }).getRange("Start");
  } catch {
    return null;
  }
}

/**
 * Whether the live selection or a range derived from it exposes `insertBreak`.
 *
 * Live Desktop Word exposes `insertBreak` on the selection object; a request
 * context can also resolve a Range. Either non-mutating method check is a
 * truthful API signal, and the enum check still gates actual break insertion.
 */
function hasInsertBreakMethod(context: Office.Context): boolean {
  const selection = getProbeSelection(context);
  if (selection !== null && selection !== undefined && hasMethod(selection, "insertBreak")) {
    return true;
  }
  const range = getProbeRange(context);
  return range !== null && hasMethod(range, "insertBreak");
}

function hasMethod(target: unknown, methodName: string): boolean {
  if (target === null || (typeof target !== "object" && typeof target !== "function")) {
    return false;
  }
  return typeof (target as { [key: string]: unknown })[methodName] === "function";
}

/**
 * Whether the host exposes the break enums the adapter requires.
 *
 * Resolved through the same shared helper `revisionAdapter` uses, so a probe
 * `true` means the adapter can resolve defined values for every supported
 * break type (`line`, `page`, `nextParagraph`) and `After`. Accepting any one
 * key from a broad union let a partial enum report support the adapter could
 * not honour.
 */
function hasWordBreakSupport(): boolean {
  return resolveBreakEnums().ok;
}

function readHostFields(host: unknown): {
  name: string | null;
  version: string | null;
} {
  if (typeof host === "string") {
    return { name: nonEmptyString(host), version: null };
  }
  if (host !== null && typeof host === "object") {
    const record = host as { name?: unknown; version?: unknown };
    return {
      name: nonEmptyString(record.name),
      version: nonEmptyString(record.version),
    };
  }
  return { name: null, version: null };
}

function readGlobalOfficeContext(): {
  host: unknown;
  diagnosticsVersion: string | null;
} | null {
  try {
    const office = (
      globalThis as unknown as {
        Office?: {
          context?: {
            host?: unknown;
            diagnostics?: { version?: unknown };
          };
        };
      }
    ).Office;
    const context = office?.context;
    if (context === null || typeof context !== "object") return null;
    const version = context.diagnostics?.version;
    return {
      host: context.host,
      diagnosticsVersion: nonEmptyString(version),
    };
  } catch {
    return null;
  }
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeHostName(name: unknown): WordCapabilities["hostName"] {
  return name === "Word" || name === "Excel" || name === "PowerPoint"
    ? (name as WordCapabilities["hostName"])
    : "unknown";
}
