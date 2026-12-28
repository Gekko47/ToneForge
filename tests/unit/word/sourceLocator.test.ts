/**
 * Tests for sourceLocator.ts — navigateToFinding.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { navigateToFinding } from "../../../src/word/sourceLocator";
import { type Finding } from "../../../src/core/domain/Finding";
import { serveRangeText, type EndConvention } from "../../helpers/statefulWord";

const BODY_TEXT = "The quick brown fox jumps over the lazy dog";
let servedText = BODY_TEXT;
let convention: EndConvention = "inclusive";

let rangeMock: {
  load: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  highlight: { color: string };
};

function mockOffice(_findings: Finding[] = []): void {
  servedText = BODY_TEXT;
  convention = "inclusive";
  rangeMock = {
    load: vi.fn(),
    set: vi.fn(),
    select: vi.fn(),
    highlight: { color: "" },
  };
  Object.defineProperty(rangeMock, "text", {
    get: () =>
      (serveRangeText({ set: rangeMock.set }, () => servedText, convention) as { text?: string })
        .text,
  });
  (globalThis as { Word?: unknown }).Word = {
    run: vi.fn(<T>(func: (context: unknown) => Promise<T>): Promise<T> =>
      func({
        document: {
          body: {
            text: BODY_TEXT,
            load: vi.fn(),
            getRange: vi.fn(() => rangeMock),
            getTrackedChanges: vi.fn(() => ({
              load: vi.fn(),
              items: [],
            })),
          },
          getSelection: vi.fn(() => ({
            load: vi.fn(),
            text: "",
          })),
        },
        host: { name: "Word", version: "16.0" },
        sync: vi.fn(),
      }),
    ),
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
  };
}

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "test-finding-001",
    kind: "deterministic",
    category: "typography.emDash",
    range: { start: 5, end: 15, unit: "character" },
    message: "Test finding",
    severity: "warning",
    evidence: "",
    nodeIds: ["abc123"],
    source: "deterministic",
    risk: "low",
    reversible: true,
    status: "new",
    confidence: 1,
    ...overrides,
  };
}

describe("navigateToFinding", () => {
  beforeEach(() => {
    mockOffice();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("narrowing a whole-body range reports the actual offset strategy", async () => {
    const finding = makeFinding();
    const result = await navigateToFinding({ finding });
    expect(result.navigated).toBe(true);
    expect(result.method).toBe("offsets");
    expect(result.message).toContain(finding.id);
    expect(result.message).toContain("abc123");
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    // A single transaction: navigation reuses the runInWord context rather than
    // starting a nested Word.run.
    expect(word.run).toHaveBeenCalledTimes(1);
    // The finding range is end-exclusive [5, 15); `Range.set` wants the inclusive
    // last character position, so the end is 14, not 15.
    expect(rangeMock.set).toHaveBeenCalledWith({ start: 5, end: 14 });
  });

  it("selects the same characters on a host whose end is exclusive", async () => {
    convention = "exclusive";
    const result = await navigateToFinding({ finding: makeFinding() });
    expect(result).toMatchObject({ navigated: true, method: "offsets" });
    expect(rangeMock.set).toHaveBeenLastCalledWith({ start: 5, end: 15 });
    expect(rangeMock.select).toHaveBeenCalledTimes(1);
  });

  it("selects nothing when no reading of the bounds returns the finding's text", async () => {
    convention = "never";
    const result = await navigateToFinding({ finding: makeFinding() });
    expect(result).toMatchObject({ navigated: false, method: "unsupported" });
    expect(result.message).toContain("did not select its exact text");
    expect(rangeMock.select).not.toHaveBeenCalled();
  });

  it("finds a Substance quotation by its words, because its offsets count in other text", async () => {
    const quoted = (actual: string): Finding =>
      makeFinding({
        kind: "consistency",
        actual,
        range: { start: 16, end: 21, unit: "character" },
      });
    await navigateToFinding({ finding: quoted("brown") });
    expect(rangeMock.set).toHaveBeenLastCalledWith({ start: 10, end: 14 });
    expect(rangeMock.select).toHaveBeenCalledTimes(1);

    const gone = await navigateToFinding({ finding: quoted("green") });
    expect(gone.navigated).toBe(false);
    expect(rangeMock.select).toHaveBeenCalledTimes(1);
  });

  it("navigates to a finding via character offsets", async () => {
    const finding = makeFinding({ nodeIds: [] });
    const result = await navigateToFinding({ finding });
    expect(result.navigated).toBe(true);
    expect(result.method).toBe("offsets");
  });

  it("returns unsupported when range is out of bounds", async () => {
    const finding = makeFinding({ range: { start: 0, end: 9999, unit: "character" } });
    const result = await navigateToFinding({ finding });
    expect(result.navigated).toBe(false);
    expect(result.method).toBe("unsupported");
  });

  it("handles navigation failure gracefully", async () => {
    (globalThis as { Word?: unknown }).Word = {
      run: async () => {
        throw new Error("Word not available");
      },
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
      InsertBreakBehavior: { Paragraph: 0 },
      BreakType: { NextParagraph: 0 },
      InsertLocation: { Before: 0 },
    };

    const finding = makeFinding();
    const result = await navigateToFinding({ finding });
    expect(result.navigated).toBe(false);
    expect(result.method).toBe("unsupported");
  });

  it("fails closed when the host cannot narrow the body range", async () => {
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: {
            text: "short",
            load: vi.fn(),
            getRange: () => ({ select: vi.fn() }),
          },
        },
        sync: vi.fn(),
      }),
    );
    const result = await navigateToFinding({
      finding: makeFinding({ range: { start: 0, end: 1, unit: "character" } }),
    });
    expect(result).toMatchObject({ navigated: false, method: "unsupported" });
  });

  it("supports highlight option", async () => {
    const finding = makeFinding();
    const result = await navigateToFinding({ finding, highlight: true });
    expect(result.navigated).toBe(true);
  });

  it("resolves a paragraph finding to its paragraph, not its index as an offset", async () => {
    const paragraphRange = { select: vi.fn(), highlight: vi.fn() };
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: {
            text: "one\ntwo\nthree",
            load: vi.fn(),
            getRange: vi.fn(() => rangeMock),
            paragraphs: { load: vi.fn(), items: [{ getRange: () => paragraphRange }] },
          },
        },
        sync: vi.fn(),
      }),
    );

    const result = await navigateToFinding({
      finding: makeFinding({
        range: { start: 2, end: 3, unit: "paragraph" },
        target: { kind: "paragraph", index: 0 },
      }),
    });

    expect(result).toMatchObject({ navigated: true, method: "nodeId" });
    // The defect: index 2 was fed to Range.set as a character offset.
    expect(rangeMock.set).not.toHaveBeenCalled();
    expect(paragraphRange.select).toHaveBeenCalled();
  });

  it("refuses when the words a finding quotes are no longer in the document", async () => {
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: {
            text: "The slow brown fox",
            load: vi.fn(),
            getRange: vi.fn(() => rangeMock),
            getReviewedText: vi.fn(() => ({
              value: "The quick brown fox",
              load: vi.fn(),
            })),
            getTrackedChanges: vi.fn(() => ({ load: vi.fn(), items: [] })),
          },
        },
        sync: vi.fn(async () => undefined),
      }),
    );

    const result = await navigateToFinding({
      finding: makeFinding({
        kind: "consistency",
        actual: "quick",
        range: { start: 4, end: 9, unit: "character" },
      }),
    });

    expect(result).toMatchObject({ navigated: false, method: "unsupported" });
    expect(result.message).toMatch(/outside/i);
    expect(rangeMock.set).not.toHaveBeenCalled();
    expect(rangeMock.select).not.toHaveBeenCalled();
  });

  it("skips a tracked deleted occurrence of repeated text and verifies the raw slice", async () => {
    const rawText = 'He said "live" "live".';
    const reviewedText = 'He said "live".';
    const deletedStart = 8;
    const deletedEnd = 15;
    let typeLoaded = false;
    let rangeLoaded = false;
    const deletedRange = {
      get start() {
        if (!rangeLoaded) throw new Error("start not loaded");
        return deletedStart;
      },
      get end() {
        if (!rangeLoaded) throw new Error("end not loaded");
        return deletedEnd;
      },
      load: vi.fn((properties: string | string[]) => {
        const names = Array.isArray(properties) ? properties : [properties];
        if (names.includes("start") && names.includes("end")) rangeLoaded = true;
      }),
    };
    const deletedItem = {
      load: vi.fn((properties: string | string[]) => {
        const names = Array.isArray(properties) ? properties : [properties];
        if (names.includes("type")) typeLoaded = true;
      }),
      get type() {
        if (!typeLoaded) throw new Error("type not loaded");
        return "Deleted";
      },
      getRange: () => deletedRange,
    };
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    servedText = rawText;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: {
            text: rawText,
            load: vi.fn(),
            getRange: vi.fn(() => rangeMock),
            getReviewedText: vi.fn(() => ({ value: reviewedText, load: vi.fn() })),
            getTrackedChanges: vi.fn(() => ({ load: vi.fn(), items: [deletedItem] })),
          },
        },
        sync: vi.fn(async () => undefined),
      }),
    );

    const result = await navigateToFinding({
      finding: makeFinding({ range: { start: 8, end: 14, unit: "character" } }),
    });

    expect(result).toMatchObject({ navigated: true, method: "offsets" });
    expect(deletedItem.load).toHaveBeenCalledWith("type");
    expect(deletedRange.load).toHaveBeenCalledWith(["start", "end"]);
    // The deleted occurrence is skipped; the live occurrence starts at 15.
    expect(rangeMock.set).toHaveBeenCalledWith({ start: 15, end: 20 });
  });

  it.each([
    ["Primary", "header"],
    ["FirstPage", "header"],
    ["EvenPages", "header"],
    ["Primary", "footer"],
    ["FirstPage", "footer"],
    ["EvenPages", "footer"],
  ] as const)("navigates a %s %s finding to its own slot", async (slot, kind) => {
    const slotRange = { select: vi.fn(), highlight: vi.fn() };
    const getHeader = vi.fn(() => ({ getRange: () => slotRange }));
    const getFooter = vi.fn(() => ({ getRange: () => slotRange }));
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: { text: "", load: vi.fn() },
          sections: {
            load: vi.fn(),
            items: [{ getHeader, getFooter }],
          },
        },
        sync: vi.fn(async () => undefined),
      }),
    );

    const result = await navigateToFinding({
      finding: makeFinding({
        range: { start: 0, end: 1, unit: kind },
        target: {
          kind,
          sectionIndex: 0,
          index: 0,
          structuralPath: `body/section/0/${kind}/${slot}`,
        },
      }),
    });

    expect(result).toMatchObject({ navigated: true, method: "nodeId" });
    const resolver = kind === "header" ? getHeader : getFooter;
    expect(resolver).toHaveBeenCalledWith(slot);
    expect(slotRange.select).toHaveBeenCalled();
  });

  it("refuses a header/footer finding whose slot cannot be determined", async () => {
    const slotRange = { select: vi.fn(), highlight: vi.fn() };
    const getHeader = vi.fn(() => ({ getRange: () => slotRange }));
    const word = (globalThis as unknown as { Word: { run: ReturnType<typeof vi.fn> } }).Word;
    word.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
      func({
        document: {
          body: { text: "", load: vi.fn() },
          sections: {
            load: vi.fn(),
            items: [{ getHeader, getFooter: vi.fn() }],
          },
        },
        sync: vi.fn(async () => undefined),
      }),
    );

    const result = await navigateToFinding({
      finding: makeFinding({
        range: { start: 0, end: 1, unit: "header" },
        target: { kind: "header", sectionIndex: 0, index: 0 },
      }),
    });

    expect(result).toMatchObject({ navigated: false, method: "unsupported" });
    expect(getHeader).not.toHaveBeenCalled();
    expect(slotRange.select).not.toHaveBeenCalled();
  });
});
