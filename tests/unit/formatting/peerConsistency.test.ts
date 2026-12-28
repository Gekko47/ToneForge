import { describe, expect, it } from "vitest";
import {
  findFormattingIssues,
  type FormattingCapabilities,
} from "../../../src/formatting/analyzer";
import {
  PEER_CONSISTENCY_CATEGORIES,
  PEER_EXCLUDED_REASON,
  findFormattingPeerIssues,
} from "../../../src/formatting/peerConsistency";
import type {
  FormattingParagraph,
  FormattingPropertyProvenance,
  FormattingSnapshot,
  TableSnapshot,
} from "../../../src/formatting/formattingSnapshot";
import { DocumentFormattingProfileSchema } from "../../../src/core/domain/StyleProfile";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../src/analysis/deterministic/documentOnlyPolicy";
import {
  ruleByCategory,
  ruleById,
  rulesInGroup,
} from "../../../src/analysis/deterministic/ruleRegistry";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../src/taskpane/findingLabels";

const CAPABILITIES = {
  supportsStyles: true,
  supportsParagraphFormat: true,
  supportsListLevel: true,
};

function fullProvenance(
  overrides: Partial<FormattingPropertyProvenance> = {},
): FormattingPropertyProvenance {
  return {
    alignment: "unknown",
    lineSpacing: "unknown",
    spaceAfter: "unknown",
    spaceBefore: "unknown",
    listLevel: "unknown",
    fontName: "unknown",
    fontSize: "unknown",
    fontColor: "unknown",
    bold: "unknown",
    italic: "unknown",
    underline: "unknown",
    ...overrides,
  };
}

function paragraph(
  index: number,
  text: string,
  overrides: Partial<FormattingParagraph> = {},
): FormattingParagraph {
  return {
    index,
    nodeId: `p-${index}`,
    sourcePath: `body/paragraph/${index}`,
    text,
    styleName: "Normal",
    alignment: null,
    lineSpacing: null,
    spaceAfter: null,
    spaceBefore: null,
    listLevel: null,
    leftIndent: null,
    rightIndent: null,
    firstLineIndent: null,
    fontName: null,
    fontSize: null,
    fontColor: null,
    bold: null,
    italic: null,
    underline: null,
    ...overrides,
  };
}

function table(index: number, overrides: Partial<TableSnapshot> = {}): TableSnapshot {
  return {
    index,
    nodeId: `t-${index}`,
    sourcePath: `body/table/${index}`,
    text: `Table ${index}`,
    styleName: null,
    headerRow: null,
    ...overrides,
  };
}

function snapshot(
  paragraphs: FormattingParagraph[],
  tables: TableSnapshot[] = [],
  coverage?: FormattingSnapshot["coverage"],
): FormattingSnapshot {
  return {
    id: "peer-snapshot",
    text: paragraphs.map((item) => item.text).join("\n\n"),
    paragraphs,
    tables,
    capturedAt: "2026-01-01T00:00:00.000Z",
    ...(coverage === undefined ? {} : { coverage }),
  };
}

function run(
  paragraphs: FormattingParagraph[],
  options: {
    tables?: TableSnapshot[];
    capabilities?: Partial<FormattingCapabilities>;
    coverage?: FormattingSnapshot["coverage"];
  } = {},
) {
  return findFormattingPeerIssues({
    snapshot: snapshot(paragraphs, options.tables ?? [], options.coverage),
    capabilities: { ...CAPABILITIES, ...(options.capabilities ?? {}) },
  });
}

function alignmentParagraph(
  index: number,
  alignment: "left" | "center" | "right" | "justified",
  provenance = "direct",
  extra: Partial<FormattingParagraph> = {},
): FormattingParagraph {
  return paragraph(index, `Paragraph ${index}`, {
    alignment,
    provenance: fullProvenance({
      alignment: provenance as FormattingPropertyProvenance["alignment"],
    }),
    ...extra,
  });
}

describe("formatting peer consistency", () => {
  it("reports the minority value inside a peer class", () => {
    const findings = run([
      alignmentParagraph(0, "left"),
      alignmentParagraph(1, "left"),
      alignmentParagraph(2, "center"),
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      kind: "formatting",
      category: PEER_CONSISTENCY_CATEGORIES.paragraph,
      range: { start: 2, end: 3, unit: "paragraph" },
      target: { kind: "paragraph", index: 2 },
      expected: "left",
      actual: "center",
      deterministic: {
        profilePath: "formatting.peerConsistency.alignment",
        expected: "left",
        actual: "center",
        classification: "internal_inconsistency",
        correctionAvailable: false,
      },
    });
    expect(findings[0]?.message).toContain("alignment");
  });

  it.each([
    ["paragraph", { styleName: "Body Text" }, "Body text"],
    ["paragraph", { styleName: "List Bullet", listLevel: 0 }, "List item"],
    ["heading", { styleName: "Heading 2" }, "Heading"],
    ["caption", { styleName: "Caption" }, "Figure 1: Caption"],
  ] as const)("finds one odd %s among ten like it: %o", (kind, extra, text) => {
    const odd = fullProvenance({ spaceAfter: "direct" });
    const findings = run(
      Array.from({ length: 10 }, (_x, index) =>
        paragraph(index, text, {
          ...extra,
          spaceAfter: index === 6 ? 18 : 6,
          provenance: odd,
        }),
      ),
    );
    expect(findings.map(({ category, range }) => [category, range.start])).toEqual([
      [PEER_CONSISTENCY_CATEGORIES[kind], 6],
    ]);
  });

  it("finds one odd table among ten", () => {
    const tables = Array.from({ length: 10 }, (_x, index) =>
      table(index, { styleName: index === 6 ? "Plain" : "Grid", headerRow: true }),
    );
    expect(run([], { tables }).map(({ range }) => range.start)).toEqual([6]);
  });

  it("reports nothing when a peer class is uniform", () => {
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "left"),
        alignmentParagraph(2, "left"),
      ]),
    ).toEqual([]);
  });

  it("requires at least three peers", () => {
    expect(run([alignmentParagraph(0, "left"), alignmentParagraph(1, "center")])).toEqual([]);
  });

  it("reports nothing on a tie or when provenance is not known", () => {
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "center"),
        alignmentParagraph(2, "right"),
      ]),
    ).toEqual([]);
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "left"),
        alignmentParagraph(2, "center"),
        alignmentParagraph(3, "center"),
      ]),
    ).toEqual([]);
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "left"),
        alignmentParagraph(2, "center", "unknown"),
      ]),
    ).toEqual([]);
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "left"),
        alignmentParagraph(2, "center", "unsupported"),
      ]),
    ).toEqual([]);
    expect(
      run([
        alignmentParagraph(0, "left"),
        alignmentParagraph(1, "left"),
        paragraph(2, "Paragraph 2", {
          alignment: null,
          provenance: fullProvenance({ alignment: "direct" }),
        }),
      ]),
    ).toEqual([]);
  });

  it("skips paragraph properties when the host does not support paragraph formatting", () => {
    expect(
      run(
        [
          alignmentParagraph(0, "left"),
          alignmentParagraph(1, "left"),
          alignmentParagraph(2, "center"),
        ],
        { capabilities: { supportsParagraphFormat: false } },
      ),
    ).toEqual([]);
  });

  it("compares paragraph indents without a provenance gate", () => {
    const findings = run([
      paragraph(0, "One", { leftIndent: 0 }),
      paragraph(1, "Two", { leftIndent: 0 }),
      paragraph(2, "Three", { leftIndent: 24 }),
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.deterministic?.profilePath).toBe("formatting.peerConsistency.leftIndent");
    expect(findings[0]?.expected).toBe("0");
    expect(findings[0]?.actual).toBe("24");
  });

  it("compares font traits only when provenance is direct or style", () => {
    const styled = (index: number, bold: boolean, origin: string) =>
      paragraph(index, `Bold ${index}`, {
        bold,
        provenance: fullProvenance({
          bold: origin as FormattingPropertyProvenance["bold"],
        }),
      });
    const findings = run([
      styled(0, true, "style"),
      styled(1, true, "style"),
      styled(2, false, "style"),
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.deterministic?.profilePath).toBe("formatting.peerConsistency.bold");
    expect(
      run([styled(0, true, "unknown"), styled(1, true, "unknown"), styled(2, false, "unknown")]),
    ).toEqual([]);
  });

  it("compares heading numbering per level and recognizes each scheme", () => {
    const headings = (styles: readonly string[], texts: readonly string[]) =>
      texts.map((text, index) =>
        paragraph(index, text, { styleName: styles[index] ?? "Heading 1" }),
      );
    const mixed = run(
      headings(["Heading 2", "Heading 2", "Heading 2"], ["1.1 Intro", "1.2 Detail", "A. Third"]),
    );
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toMatchObject({
      category: PEER_CONSISTENCY_CATEGORIES.heading,
      range: { start: 2, end: 3, unit: "paragraph" },
      expected: "1.1",
      actual: "A.",
    });
    const uniformSets = [
      ["1. First", "1. Second", "1. Third"],
      ["1.1 First", "1.2 Second", "1.3 Third"],
      ["A. First", "B. Second", "C. Third"],
      ["(a) First", "(b) Second", "(c) Third"],
      ["Section 1 First", "Section 2 Second", "Section 3 Third"],
    ];
    uniformSets.forEach((texts) => {
      expect(run(headings(["Heading 1", "Heading 1", "Heading 1"], texts))).toEqual([]);
    });
    expect(
      run(
        headings(["Heading 1", "Heading 1", "Heading 2"], ["1. First", "1. Second", "1.1 Third"]),
      ),
    ).toEqual([]);
  });

  it("compares caption label and separator forms within a caption role", () => {
    const captions = (texts: readonly string[]) =>
      texts.map((text, index) => paragraph(index, text, { styleName: "Caption" }));
    expect(run(captions(["Figure 1: One", "Figure 2: Two", "Figure 3: Three"]))).toEqual([]);
    const labelMix = run(captions(["Figure 1: One", "Figure 2: Two", "Fig. 3: Three"]));
    expect(labelMix).toHaveLength(1);
    expect(labelMix[0]?.deterministic?.profilePath).toBe("formatting.peerConsistency.captionLabel");
    expect(labelMix[0]?.expected).toBe("Figure");
    expect(labelMix[0]?.actual).toBe("Fig.");

    const separatorMix = run(captions(["Figure 1: One", "Figure 2: Two", "Figure 3. Three"]));
    expect(separatorMix).toHaveLength(1);
    expect(separatorMix[0]?.deterministic?.profilePath).toBe(
      "formatting.peerConsistency.captionSeparator",
    );
    expect(separatorMix[0]?.expected).toBe(":");
    expect(separatorMix[0]?.actual).toBe(".");

    expect(
      run(captions(["Figure 1: One", "Figure 2: Two", "Table 1: Three", "Table 2: Four"])),
    ).toEqual([]);
  });

  it("compares table metadata as table-level peers when present", () => {
    const findings = run([], {
      tables: [
        table(0, { styleName: "Grid", headerRow: true }),
        table(1, { styleName: "Grid", headerRow: true }),
        table(2, { styleName: "Plain", headerRow: false }),
        table(3),
      ],
    });
    const style = findings.filter(
      (finding) => finding.deterministic?.profilePath === "formatting.peerConsistency.tableStyle",
    );
    expect(style).toHaveLength(1);
    expect(style[0]).toMatchObject({
      category: PEER_CONSISTENCY_CATEGORIES.table,
      range: { start: 2, end: 3, unit: "table" },
      target: { kind: "table", index: 2 },
      expected: "Grid",
      actual: "Plain",
    });
    const header = findings.filter(
      (finding) =>
        finding.deterministic?.profilePath === "formatting.peerConsistency.tableHeaderRow",
    );
    expect(header).toHaveLength(1);
    expect(header[0]?.expected).toBe("true");
    expect(header[0]?.actual).toBe("false");
    expect(findings.some((finding) => finding.range.start === 3)).toBe(false);
    expect(
      run([], {
        tables: [table(0, { styleName: "Grid" }), table(1, { styleName: "Plain" })],
      }),
    ).toEqual([]);
  });

  it("does not report a paragraph the formatting/direct rule reports on the same range", () => {
    const profile = DocumentFormattingProfileSchema.parse({
      bodyStyle: { styleName: "Normal", styleControlledFormatting: true },
    });
    const paragraphs = [
      alignmentParagraph(0, "left"),
      alignmentParagraph(1, "left"),
      alignmentParagraph(2, "center", "direct", {
        fontName: "Arial",
        provenance: fullProvenance({ alignment: "direct", fontName: "direct" }),
      }),
      alignmentParagraph(3, "center"),
    ];
    const formattingSnapshot = snapshot(paragraphs, [], {
      paragraphCollection: "complete",
      directFormattingProvenance: "partial",
      unsupported: [],
    });
    const directFindings = findFormattingIssues({
      snapshot: formattingSnapshot,
      profile,
      structure: {
        allowSkippedHeadingLevels: false,
        maxHeadingLevel: 6,
        reportEmptyHeadings: true,
        reportUnknownStyles: true,
      },
      capabilities: CAPABILITIES,
    });
    const directRanges = directFindings
      .filter((finding) => finding.category === "formatting.directFormatting")
      .map((finding) => `${finding.range.start}-${finding.range.end}`);
    expect(directRanges).toEqual(["2-3"]);

    const peerFindings = findFormattingPeerIssues({
      snapshot: formattingSnapshot,
      capabilities: CAPABILITIES,
    });
    expect(peerFindings.map((finding) => finding.range.start)).toEqual([3]);
    expect(
      peerFindings.some((finding) =>
        directRanges.includes(`${finding.range.start}-${finding.range.end}`),
      ),
    ).toBe(false);
  });

  it("records the excluded inline and note-level scope reason", () => {
    expect(PEER_EXCLUDED_REASON).toBe("no run-level or note scope in the snapshot");
  });

  it("registers the formatting peer rule as profile-free and report-only", () => {
    const rule = ruleById("formatting/peerConsistency");
    expect(rule).toMatchObject({
      group: "formatting",
      scope: "paragraph",
      category: PEER_CONSISTENCY_CATEGORIES.paragraph,
      emits: [
        PEER_CONSISTENCY_CATEGORIES.paragraph,
        PEER_CONSISTENCY_CATEGORIES.heading,
        PEER_CONSISTENCY_CATEGORIES.caption,
        PEER_CONSISTENCY_CATEGORIES.table,
      ],
      profilePaths: [],
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
    });
    expect(rulesInGroup("formatting")).toContain(rule);
    expect(ruleByCategory(PEER_CONSISTENCY_CATEGORIES.table)?.id).toBe(
      "formatting/peerConsistency",
    );
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("formatting/peerConsistency");
    Object.values(PEER_CONSISTENCY_CATEGORIES).forEach((category) => {
      expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has(category)).toBe(true);
      expect(FINDING_LABELS[category]).toBeDefined();
    });
  });
});
