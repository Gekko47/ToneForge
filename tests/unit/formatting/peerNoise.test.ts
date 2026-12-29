/** Numbered sections among unnumbered pages, and cover lines. */
import { describe, expect, it } from "vitest";
import { findFormattingPeerIssues } from "../../../src/formatting/peerConsistency";
import {
  FormattingSnapshotSchema,
  type FormattingSnapshot,
} from "../../../src/formatting/formattingSnapshot";

interface Line {
  readonly text: string;
  readonly styleName?: string;
  readonly alignment?: "left" | "center";
  readonly bold?: boolean;
  readonly fontSize?: number;
  /** Italic, underline and font, where a test is about them. */
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly fontName?: string;
}

function issues(lines: readonly Line[]) {
  const snapshot: FormattingSnapshot = FormattingSnapshotSchema.parse({
    id: "noise",
    text: lines.map(({ text }) => text).join("\n\n"),
    capturedAt: "2026-01-01T00:00:00.000Z",
    tables: [],
    paragraphs: lines.map((line, index) => ({
      index,
      nodeId: `p-${index}`,
      sourcePath: `body/paragraph/${index}`,
      text: line.text,
      styleName: line.styleName ?? "Normal",
      alignment: line.alignment ?? null,
      lineSpacing: null,
      spaceAfter: null,
      spaceBefore: null,
      listLevel: null,
      leftIndent: null,
      rightIndent: null,
      firstLineIndent: null,
      fontName: line.fontName ?? null,
      fontSize: line.fontSize ?? null,
      fontColor: null,
      bold: line.bold ?? null,
      italic: line.italic ?? null,
      underline: line.underline ?? null,
      provenance: {
        alignment: "style",
        lineSpacing: "unknown",
        spaceAfter: "unknown",
        spaceBefore: "unknown",
        listLevel: "unknown",
        fontName: line.fontName === undefined ? "unknown" : "style",
        fontSize: "style",
        fontColor: "unknown",
        bold: "style",
        italic: line.italic === undefined ? "unknown" : "direct",
        underline: line.underline === undefined ? "unknown" : "direct",
      },
    })),
  });
  return findFormattingPeerIssues({
    snapshot,
    capabilities: {
      supportsStyles: true,
      supportsParagraphFormat: true,
      supportsListLevel: true,
    },
  }).map((finding) => finding.evidence);
}

const heading = (text: string): Line => ({ text, styleName: "Heading 1" });
const NOTES = ["Keys", "Meters", "Bins", "Parking", "Signs", "Bells", "Locks", "Lamps"];
const SECTIONS = ["Roof", "Walls", "Floors", "Doors", "Drains", "Stairs"];
const numbered = SECTIONS.map((name, index) => heading(`${index + 1}. ${name}`));

describe("heading numbering between the first and last numbered heading", () => {
  it("finds an unnumbered heading inside the run", () => {
    expect(
      issues(["1. Roof", "2. Walls", "Floors", "3. Doors"].map((text) => heading(text))),
    ).toEqual(["Floors"]);
  });

  it("stays quiet on unnumbered front and back matter", () => {
    expect(issues([heading("School roof"), ...numbered, ...NOTES.map(heading)])).toEqual([]);
  });

  it("reads lower levels that start again under each number", () => {
    const sub = ["1.1 Slates", "1.2 Laths", "2.1 Brick", "2.2 Render"].map(heading);
    expect(issues([...NOTES.map(heading), ...sub])).toEqual([]);
  });

  it("still compares every heading when the numbers have a gap", () => {
    const lines = ["1. Roof", "2. Walls", "5. Floors", "Doors"].map(heading);
    expect(issues(lines)).toEqual(["Doors"]);
  });
});

describe("alignment before the first heading", () => {
  const body = (text: string): Line => ({ text, alignment: "left" });
  const centred = (text: string): Line => ({ text, alignment: "center" });
  const rest = [heading("Scope"), body("One."), body("Two."), body("Three."), body("Four.")];

  it("leaves a centred title page alone", () => {
    expect(issues([centred("Bakery lease"), centred("Survey"), ...rest])).toEqual([]);
  });

  it("finds a centred paragraph in the body", () => {
    expect(issues([centred("Bakery lease"), ...rest, centred("Five.")])).toEqual(["Five."]);
  });
});

describe("bold and size before the first heading", () => {
  const plain = (text: string): Line => ({ text, bold: false, fontSize: 11 });
  const cover = (text: string): Line => ({ text, bold: true, fontSize: 24 });
  const rest = [heading("Scope"), ...["One.", "Two.", "Three.", "Four."].map(plain)];

  it("leaves bold, large cover lines alone", () => {
    expect(issues([cover("Bakery lease"), cover("Survey"), ...rest])).toEqual([]);
  });

  it("finds a bold, large paragraph in the body", () => {
    const found = issues([cover("Bakery lease"), ...rest, cover("Five.")]);
    expect(found).toEqual(["Five.", "Five."]);
  });
});

describe.each([
  ["italic", { italic: false }, { italic: true }],
  ["underline", { underline: false }, { underline: true }],
  ["font", { fontName: "Arial" }, { fontName: "Georgia" }],
] as const)("%s before the first heading", (_name, usual, own) => {
  const plain = (text: string): Line => ({ text, ...usual });
  const cover = (text: string): Line => ({ text, ...own });
  const rest = [heading("Scope"), ...["One.", "Two.", "Three.", "Four."].map(plain)];

  it("leaves cover lines alone", () => {
    expect(issues([cover("Bakery lease"), cover("Survey"), ...rest])).toEqual([]);
  });

  it("finds the same paragraph in the body", () => {
    expect(issues([cover("Bakery lease"), ...rest, cover("Five.")])).toEqual(["Five."]);
  });
});
