import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { probeWordCapabilities, toAnalysisCapabilities } from "../../../src/word/capabilityProbe";
import { setCachedHostInfo } from "../../../src/shared/office/hostInfo";

function setOffice(office: unknown) {
  const globals = globalThis as { Office?: unknown; Word?: unknown };
  if (office === undefined) {
    globals.Office = undefined;
    return;
  }
  const { run, ...officeMembers } = office as Record<string, unknown>;
  globals.Office = officeMembers;
  if (typeof run === "function") {
    globals.Word = {
      run,
      BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
      InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
    };
  }
}

function fullOffice(overrides: Record<string, unknown> = {}) {
  const getRange = vi.fn(() => ({
    text: "",
    insertText: vi.fn(),
    insertBreak: vi.fn(),
    insertParagraph: vi.fn(),
    insertOoxml: vi.fn(),
    load: vi.fn(),
  }));
  return {
    run: <T>(func: (context: unknown) => Promise<T>): Promise<T> =>
      func({
        document: {
          body: { text: "", load: vi.fn(), getRange, getTrackedChanges: vi.fn() },
          getSelection: vi.fn(() => ({ getRange })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
          changeTrackingMode: "Off",
        },
        host: { name: "Word", version: "16.0" },
        sync: vi.fn(),
        ...overrides,
      }),
    roamingSettings: {
      get: vi.fn(),
      set: vi.fn(),
      saveAsync: vi.fn(),
    },
    InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
  };
}

/**
 * The live Desktop Word shape observed by agent-assisted diagnostics on
 * 2026-12-18 (Word 16.0.20625.20232, Edge WebView2 159.0.4402.55):
 * `Word.run` delivers a request context with no `host`/`requirements`,
 * `Office.context.host` is the string `"Word"`, `Office.context.diagnostics.version`
 * carries the build, `Office.context.requirements` carries the requirement set,
 * and `Word.BreakType`/`Word.InsertLocation` use lowercase keys.
 */
function liveWordOffice(requirementsSupported = true) {
  const range = {
    text: "",
    insertText: vi.fn(),
    insertBreak: vi.fn(),
    insertParagraph: vi.fn(),
    insertOoxml: vi.fn(),
    set: vi.fn(),
    load: vi.fn(),
    font: { name: "", size: 0, color: "", set: vi.fn() },
    paragraphFormat: { set: vi.fn() },
    listFormat: { set: vi.fn() },
  };
  const selection = { ...range, getRange: vi.fn(() => range) };
  return {
    run: <T>(func: (context: unknown) => Promise<T>): Promise<T> =>
      func({
        document: {
          body: {
            text: "",
            load: vi.fn(),
            getRange: vi.fn(() => range),
            paragraphs: { load: vi.fn(), items: [] },
            getTrackedChanges: vi.fn(),
          },
          getSelection: vi.fn(() => selection),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          sections: { load: vi.fn(), items: [] },
          load: vi.fn(),
          changeTrackingMode: "Off",
        },
        sync: vi.fn(),
      }),
    context: {
      host: "Word",
      diagnostics: { version: "16.0.20625.20232" },
      requirements: {
        isSetSupported: vi.fn(
          (set: string, version: string) =>
            set === "WordApiDesktop" && version === "1.4" && requirementsSupported,
        ),
      },
    },
    roamingSettings: {
      get: vi.fn(),
      set: vi.fn(),
      saveAsync: vi.fn(),
    },
  };
}

function setLiveOffice(requirementsSupported = true) {
  const office = liveWordOffice(requirementsSupported);
  setOffice(office);
  const word = (globalThis as { Word?: Record<string, unknown> }).Word;
  if (word) {
    word.BreakType = {
      next: 0,
      line: 1,
      page: 2,
      sectionNext: 3,
      sectionContinuous: 4,
      sectionEven: 5,
      sectionOdd: 6,
    };
    word.InsertLocation = { before: 0, after: 1, start: 2, end: 3, replace: 4 };
  }
  return office;
}

describe("probeWordCapabilities", () => {
  let originalOffice: unknown;

  beforeEach(() => {
    originalOffice = (globalThis as unknown as { Office?: unknown }).Office;
    setCachedHostInfo(null);
  });

  afterEach(() => {
    setOffice(originalOffice);
    setCachedHostInfo(null);
  });

  it("returns a capability object with all keys", async () => {
    setOffice(fullOffice());
    const caps = await probeWordCapabilities();
    expect(caps).toHaveProperty("supportsInsertText");
    expect(caps).toHaveProperty("supportsReplaceText");
    expect(caps).toHaveProperty("supportsInsertParagraph");
    expect(caps).toHaveProperty("supportsInsertBreak");
    expect(caps).toHaveProperty("supportsStyles");
    expect(caps).toHaveProperty("supportsRevisions");
    expect(caps).toHaveProperty("hostName");
    expect(caps).toHaveProperty("hostVersion");
    expect(["Word", "Excel", "PowerPoint", "unknown"]).toContain(caps.hostName);
  });

  it("returns truthful capabilities from a full host", async () => {
    setOffice(fullOffice());
    const caps = await probeWordCapabilities();
    expect(caps.supportsInsertText).toBe(true);
    expect(caps.supportsReplaceText).toBe(true);
    expect(caps.supportsInsertParagraph).toBe(true);
    expect(caps.supportsInsertBreak).toBe(true);
    expect(caps.supportsStyles).toBe(true);
    expect(caps.supportsRevisions).toBe(true);
    expect(caps.hostName).toBe("Word");
  });

  it("reports supportsRevisions:false when change tracking APIs are missing", async () => {
    // The Word JavaScript API exposes tracking control as
    // Document.changeTrackingMode (WordApi 1.4) with a trackRevisions
    // desktop fallback — there is no document.trackedChanges property.
    // A working Track Changes toggle in the Word UI does not imply these
    // APIs exist, so a document without them must report false.
    setOffice(
      fullOffice({
        document: {
          body: {
            text: "",
            load: vi.fn(),
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsRevisions).toBe(false);
  });

  it("reports supportsRevisions:true via the trackRevisions desktop fallback", async () => {
    setOffice(
      fullOffice({
        document: {
          body: {
            text: "",
            load: vi.fn(),
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
          trackRevisions: false,
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsRevisions).toBe(true);
  });

  it("reports supportsStyles:false when styles collection is empty", async () => {
    setOffice(
      fullOffice({
        document: {
          body: {
            text: "",
            load: vi.fn(),
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: { name: "", load: vi.fn(), items: [] },
          trackedChanges: { load: vi.fn(), items: [] },
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsStyles).toBe(false);
  });

  it("normalizes unknown host to 'unknown'", async () => {
    setOffice(fullOffice({ host: { name: "Bogus", version: "0.0" } }));
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("unknown");
  });

  it("normalizes Excel and PowerPoint host names", async () => {
    setOffice(fullOffice({ host: { name: "Excel", version: "16.0" } }));
    expect((await probeWordCapabilities()).hostName).toBe("Excel");
    setOffice(fullOffice({ host: { name: "PowerPoint", version: "16.0" } }));
    expect((await probeWordCapabilities()).hostName).toBe("PowerPoint");
  });

  it("returns all-false capabilities when Word.run throws", async () => {
    setOffice({
      run: vi.fn().mockRejectedValue(new Error("Office not ready")),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
      InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
    });
    const caps = await probeWordCapabilities();
    expect(caps.supportsInsertText).toBe(false);
    expect(caps.supportsReplaceText).toBe(false);
    expect(caps.supportsInsertParagraph).toBe(false);
    expect(caps.supportsInsertBreak).toBe(false);
    expect(caps.supportsStyles).toBe(false);
    expect(caps.supportsRevisions).toBe(false);
    expect(caps.hostName).toBe("unknown");
  });

  it("returns all-false capabilities when Office is unavailable", async () => {
    setOffice(undefined);
    const caps = await probeWordCapabilities();
    expect(caps.supportsInsertText).toBe(false);
    expect(caps.supportsReplaceText).toBe(false);
    expect(caps.supportsInsertParagraph).toBe(false);
    expect(caps.supportsInsertBreak).toBe(false);
    expect(caps.supportsStyles).toBe(false);
    expect(caps.supportsRevisions).toBe(false);
    expect(caps.hostName).toBe("unknown");
    expect(caps.hostVersion).toBeNull();
  });

  it("detects break support from the Word global when Office.InsertBreakBehavior is absent", async () => {
    // Reproduces the live Desktop Word (WebView2, 2026-09-22) diagnostics:
    // `Word.InsertLocation: true` but `Office.InsertBreakBehavior: false`.
    const previousWord = (globalThis as { Word?: unknown }).Word;
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const officeWithoutBreakBehavior = fullOffice();
    delete (officeWithoutBreakBehavior as Record<string, unknown>).InsertBreakBehavior;
    setOffice(officeWithoutBreakBehavior);
    (globalThis as { Word?: unknown }).Word = {
      // Route Word.run through the full mock so the probe range resolves;
      // the setup.ts Office double's getSelection lacks getRange.
      run: officeWithoutBreakBehavior.run,
      BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
      InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
    };
    try {
      const caps = await probeWordCapabilities();
      expect(caps.supportsInsertBreak).toBe(true);
    } finally {
      (globalThis as { Word?: unknown }).Word = previousWord;
      setOffice(previousOffice);
    }
  });

  it("detects insertBreak from live lowercase enums and selection.insertBreak", async () => {
    setLiveOffice();
    const caps = await probeWordCapabilities();
    expect(caps.supportsInsertBreak).toBe(true);
  });

  it("checks the selection's insertBreak function when the selection resolves no range", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(() => ({ insertBreak: vi.fn() })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
          changeTrackingMode: "Off",
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsInsertBreak).toBe(true);
  });

  it("reports supportsInsertBreak false when no insertBreak method is exposed", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(() => ({ getRange: vi.fn(() => ({ text: "" })) })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
          changeTrackingMode: "Off",
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsInsertBreak).toBe(false);
  });

  it("reports supportsInsertBreak false when no break enum is exposed", async () => {
    const office = fullOffice();
    delete (office as Record<string, unknown>).InsertBreakBehavior;
    setOffice(office);
    const word = (globalThis as { Word?: Record<string, unknown> }).Word;
    if (word) {
      word.BreakType = {};
      word.InsertLocation = {};
    }
    expect((await probeWordCapabilities()).supportsInsertBreak).toBe(false);
  });

  it("reports supportsInsertBreak false when enums expose only unrelated union members", async () => {
    // The adapter can only insert the supported break types at `After`; a
    // probe that accepted any one member from the union would report support
    // for a host on which `insertBreak` receives undefined arguments.
    const office = fullOffice();
    delete (office as Record<string, unknown>).InsertBreakBehavior;
    setOffice(office);
    const word = (globalThis as { Word?: Record<string, unknown> }).Word;
    if (word) {
      word.BreakType = { sectionNext: 3, sectionContinuous: 4, sectionEven: 5, sectionOdd: 6 };
      word.InsertLocation = { replace: 4 };
    }
    expect((await probeWordCapabilities()).supportsInsertBreak).toBe(false);
  });

  it("reports supportsInsertBreak false when a required break type member is missing", async () => {
    const office = fullOffice();
    delete (office as Record<string, unknown>).InsertBreakBehavior;
    setOffice(office);
    const word = (globalThis as { Word?: Record<string, unknown> }).Word;
    if (word) {
      word.BreakType = { next: 0, page: 2 };
      word.InsertLocation = { before: 0, after: 1, start: 2, end: 3, replace: 4 };
    }
    expect((await probeWordCapabilities()).supportsInsertBreak).toBe(false);
  });

  it("uses request-context host version when the host exposes it", async () => {
    setOffice(fullOffice());
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("Word");
    expect(caps.hostVersion).toBe("16.0");
  });

  it("reads host identity and version from global Office.context and diagnostics on the live shape", async () => {
    setLiveOffice();
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("Word");
    expect(caps.hostVersion).toBe("16.0.20625.20232");
  });

  it("reads the global Office.context.host string without fabricating a missing version", async () => {
    const office = liveWordOffice();
    const contextWithoutDiagnostics = { ...office.context };
    delete (contextWithoutDiagnostics as { diagnostics?: unknown }).diagnostics;
    setOffice({ ...office, context: contextWithoutDiagnostics });
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("Word");
    expect(caps.hostVersion).toBeNull();
  });

  it("normalizes empty request-host fields so onReady host and diagnostics version apply", async () => {
    setCachedHostInfo({ host: "Word", platform: "PC" });
    setOffice({
      ...fullOffice({ host: { name: "", version: "" } }),
      context: { diagnostics: { version: "16.0.20625.20232" } },
    });
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("Word");
    expect(caps.hostVersion).toBe("16.0.20625.20232");
  });

  it("normalizes an empty global object host version so diagnostics.version applies", async () => {
    setOffice({
      ...fullOffice({ host: undefined }),
      context: {
        host: { name: "", version: "" },
        diagnostics: { version: "16.0.20625.20232" },
      },
    });
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("unknown");
    expect(caps.hostVersion).toBe("16.0.20625.20232");
  });

  it("reports an empty-string global host/version as unknown/null", async () => {
    setOffice({
      ...fullOffice({ host: undefined }),
      context: { host: "", diagnostics: { version: "" } },
    });
    const caps = await probeWordCapabilities();
    expect(caps.hostName).toBe("unknown");
    expect(caps.hostVersion).toBeNull();
  });

  it("uses global Office.context.requirements for ranged replacement when RequestContext omits it", async () => {
    setLiveOffice();
    const caps = await probeWordCapabilities();
    expect(caps.supportsRangedReplacement).toBe(true);
  });

  it("keeps supportsRangedReplacement false when WordApiDesktop 1.4 is not served", async () => {
    // The live selection Range still exposes `set`; the requirement set is the
    // authority and the probe must not turn the method into a positive claim.
    setLiveOffice(false);
    const caps = await probeWordCapabilities();
    expect(caps.supportsRangedReplacement).toBe(false);
  });

  it("uses the request-context requirement set when the host provides it", async () => {
    setOffice(
      fullOffice({
        requirements: {
          isSetSupported: vi.fn(
            (set: string, version: string) => set === "WordApiDesktop" && version === "1.4",
          ),
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsRangedReplacement).toBe(true);
  });

  it("reports supportsStyles:true when the styles lookup API exists but items load empty", async () => {
    setOffice(
      fullOffice({
        document: {
          body: {
            text: "",
            load: vi.fn(),
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: {
            name: "",
            load: vi.fn(),
            items: [],
            getByNameOrNullObject: vi.fn(),
          },
          trackedChanges: { load: vi.fn(), items: [] },
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsStyles).toBe(true);
  });

  it("supportsInsertText and supportsReplaceText share the same underlying probe", async () => {
    setOffice(fullOffice());
    const caps = await probeWordCapabilities();
    // The Word JS API has one `insertText` method; replace uses the same
    // method with "Replace" mode, so both flags must agree.
    expect(caps.supportsInsertText).toBe(caps.supportsReplaceText);
  });

  /**
   * The namespace is `Office.contextMenu`, singular. The probe used to check
   * `Office.contextMenus` and `Office.ui.contextMenus`, neither of which exists
   * in the Office.js surface, so it answered `false` on every host — including
   * fully capable ones. A probe that always says no is worse than none, because
   * callers read it as evidence rather than as an absence of testing.
   */
  it("detects the context menu API on the namespace that actually exists", async () => {
    setOffice({ ...fullOffice(), contextMenu: { requestUpdate: vi.fn() } });
    expect((await probeWordCapabilities()).supportsContextMenuApi).toBe(true);
  });

  it("reports no context menu API on a host that lacks it", async () => {
    setOffice(fullOffice());
    expect((await probeWordCapabilities()).supportsContextMenuApi).toBe(false);
  });

  it("detects the ribbon update API, which enabling a control depends on", async () => {
    setOffice({ ...fullOffice(), ribbon: { requestUpdate: vi.fn() } });
    expect((await probeWordCapabilities()).supportsRibbonUpdate).toBe(true);
  });

  it("reports no ribbon update API on a host that lacks it", async () => {
    setOffice(fullOffice());
    expect((await probeWordCapabilities()).supportsRibbonUpdate).toBe(false);
  });

  /*
   * Tables, sections and headers/footers. Each flag defaults to `false` and the
   * checks that would consume it refuse to run when it is false, so a host that
   * hides a collection produces "not examined" rather than a clean document.
   */
  it("detects the body table collection", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn(), tables: { items: [] } },
          getSelection: vi.fn(),
          styles: { name: "", load: vi.fn(), items: [] },
          load: vi.fn(),
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsTables).toBe(true);
  });

  it("reports no table support on a host without the collection", async () => {
    setOffice(fullOffice());
    expect((await probeWordCapabilities()).supportsTables).toBe(false);
  });

  it("detects the document section collection", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(),
          styles: { name: "", load: vi.fn(), items: [] },
          sections: { load: vi.fn(), items: [{ getHeader: vi.fn(), getFooter: vi.fn() }] },
          load: vi.fn(),
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsSections).toBe(true);
    expect(caps.supportsHeadersFooters).toBe(true);
  });

  /*
   * A header or footer is a `Body` returned by `Section.getHeader(type)`, not a
   * member of a `headers`/`footers` collection. A section that cannot hand one
   * back is a host without header/footer access even though the section itself
   * loaded, which is why the two flags are probed separately.
   */
  it("reports no header or footer access when a section cannot return one", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(),
          styles: { name: "", load: vi.fn(), items: [] },
          sections: { load: vi.fn(), items: [{ body: {} }] },
          load: vi.fn(),
        },
      }),
    );
    const caps = await probeWordCapabilities();
    expect(caps.supportsSections).toBe(true);
    expect(caps.supportsHeadersFooters).toBe(false);
  });

  /*
   * Tracked change inspection (WordApi 1.6) and OOXML insertion (WordApi 1.1).
   * Both are the canonical Word APIs for revision-aware editing: inspection
   * reads existing revisions, and OOXML authors new ones under the ToneForge
   * name. Each defaults to false, so a host that hides the method produces
   * a stated refusal rather than a silent pass.
   */
  it("detects tracked change inspection support", async () => {
    setOffice(fullOffice());
    expect((await probeWordCapabilities()).supportsTrackedChangeInspection).toBe(true);
  });

  it("reports no tracked change inspection on a host without the method", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsTrackedChangeInspection).toBe(false);
  });

  it("detects OOXML insertion support", async () => {
    setOffice(fullOffice());
    expect((await probeWordCapabilities()).supportsInsertOoxml).toBe(true);
  });

  it("reports no OOXML insertion on a host without the method", async () => {
    setOffice(
      fullOffice({
        document: {
          body: { text: "", load: vi.fn(), getRange: vi.fn() },
          getSelection: vi.fn(() => ({
            getRange: vi.fn(() => ({ insertText: vi.fn(), load: vi.fn() })),
          })),
          styles: { name: "", load: vi.fn(), items: [{ name: "Normal" }] },
          load: vi.fn(),
        },
      }),
    );
    expect((await probeWordCapabilities()).supportsInsertOoxml).toBe(false);
  });
});

/*
 * The narrowing that every acquisition decision depends on.
 *
 * The preview used to call the orchestrator with no `capabilities` at all, so
 * it planned against `FALLBACK_CAPABILITIES` — every flag false — and its
 * report listed `styles, styleBuiltin, isListItem, listItem, alignment,
 * lineSpacing, spaceAfter, spaceBefore, font` as unsupported for a Word host
 * that serves every one. The pane was reporting its own ignorance as the
 * host's. This is the function that stops the gap reopening, and the assertion
 * that a probed `true` survives the crossing — a narrowing that quietly dropped
 * a flag would reproduce the original bug in a new shape.
 */
describe("toAnalysisCapabilities", () => {
  it("carries every probed capability across", () => {
    const probed = {
      supportsInsertText: true,
      supportsReplaceText: true,
      supportsInsertParagraph: true,
      supportsInsertBreak: true,
      supportsStyles: true,
      supportsParagraphFormat: true,
      supportsCharacterFormat: true,
      supportsResetCharacterFormatting: true,
      supportsListLevel: true,
      supportsRevisions: true,
      supportsSelection: true,
      supportsRangedReplacement: true,
      supportsParagraphResolution: true,
      supportsHighlight: true,
      supportsContextMenuApi: true,
      supportsTables: false,
      supportsHeadersFooters: false,
      supportsSections: false,
      supportsTrackedChangeInspection: true,
      supportsInsertOoxml: true,
      supportsRibbonUpdate: true,
      hostName: "Word" as const,
      hostVersion: "16.0",
    };
    const narrowed = toAnalysisCapabilities(probed);

    expect(narrowed.supportsStyles).toBe(true);
    expect(narrowed.supportsParagraphFormat).toBe(true);
    expect(narrowed.supportsRevisions).toBe(true);
    expect(narrowed.supportsTrackedChangeInspection).toBe(true);
    expect(narrowed.supportsInsertOoxml).toBe(true);
    expect(narrowed.hostName).toBe("Word");
    expect(narrowed.hostVersion).toBe("16.0");
  });

  it("does not invent support the probe did not claim", () => {
    const probed = {
      ...toAnalysisCapabilities({
        supportsInsertText: true,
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
        supportsTables: false,
        supportsHeadersFooters: false,
        supportsSections: false,
        supportsTrackedChangeInspection: false,
        supportsInsertOoxml: false,
        supportsRibbonUpdate: false,
        hostName: "unknown" as const,
        hostVersion: null,
      }),
      supportsRibbonUpdate: true,
    };
    const narrowed = toAnalysisCapabilities(probed);

    // The one flag the probe had true, carried. The rest stay false rather than
    // being filled in, because a narrowing is not an opportunity to guess.
    expect(narrowed.supportsInsertText).toBe(true);
    expect(narrowed.supportsStyles).toBe(false);
    expect(narrowed.supportsRevisions).toBe(false);
    expect(narrowed.supportsTrackedChangeInspection).toBe(false);
    expect(narrowed.supportsInsertOoxml).toBe(false);
  });
});
