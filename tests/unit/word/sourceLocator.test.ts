/**
 * Tests for sourceLocator.ts — navigateToFinding.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { navigateToFinding } from "../../../src/word/sourceLocator";
import { type Finding } from "../../../src/core/domain/Finding";

let rangeMock: {
  load: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  highlight: { color: string };
};

function mockOffice(_findings: Finding[] = []): void {
  rangeMock = {
    load: vi.fn(),
    set: vi.fn(),
    select: vi.fn(),
    highlight: { color: "" },
  };
  (globalThis as { Office?: unknown }).Office = {
    run: vi.fn(<T>(func: (context: unknown) => Promise<T>): Promise<T> =>
      func({
        document: {
          body: {
            text: "The quick brown fox jumps over the lazy dog",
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
    const office = (globalThis as unknown as { Office: { run: ReturnType<typeof vi.fn> } }).Office;
    // A single transaction: navigation reuses the runInWord context rather than
    // starting a nested Word.run.
    expect(office.run).toHaveBeenCalledTimes(1);
    // The finding range is end-exclusive [5, 15); `Range.set` wants the inclusive
    // last character position, so the end is 14, not 15.
    expect(rangeMock.set).toHaveBeenCalledWith({ start: 5, end: 14 });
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
    (globalThis as { Office?: unknown }).Office = {
      run: async () => {
        throw new Error("Office not available");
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
    const office = (globalThis as unknown as { Office: { run: ReturnType<typeof vi.fn> } }).Office;
    office.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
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
    const office = (globalThis as unknown as { Office: { run: ReturnType<typeof vi.fn> } }).Office;
    office.run.mockImplementation(async (func: (context: unknown) => Promise<unknown>) =>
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
});
