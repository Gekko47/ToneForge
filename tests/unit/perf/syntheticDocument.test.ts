// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SYNTHETIC_PRESETS,
  buildSyntheticDocument,
  countWords,
  editBlock,
} from "../../helpers/syntheticDocument";
import { measureMedian, expectWithinBudget, perfGuardsSkipped } from "../../helpers/perfBudget";
import { countUserEvents } from "../../helpers/journey";
import {
  DocumentSnapshotSchema,
  type DocumentNode,
} from "../../../src/core/domain/DocumentSnapshot";
import { FormattingSnapshotSchema } from "../../../src/formatting/formattingSnapshot";

function snapshotFromDoc(doc: ReturnType<typeof buildSyntheticDocument>) {
  return DocumentSnapshotSchema.parse({
    documentId: "synthetic-doc",
    versionToken: "v1",
    contentHash: "hash-1",
    structuralHash: "struct-1",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: doc.analysisText,
    analysisText: doc.analysisText,
    analysisStart: 0,
    analysisEnd: doc.analysisText.length,
    analysisTruncated: false,
    nodes: [...doc.nodes],
  });
}

function nodeStyles(doc: ReturnType<typeof buildSyntheticDocument>): string[] {
  return doc.formatting.paragraphs.map((paragraph) => paragraph.styleName ?? "");
}

afterEach(() => vi.unstubAllEnvs());

describe("buildSyntheticDocument", () => {
  it("is deterministic per seed and differs across seeds", () => {
    const first = buildSyntheticDocument({ words: 600, seed: 7 });
    const second = buildSyntheticDocument({ words: 600, seed: 7 });
    const other = buildSyntheticDocument({ words: 600, seed: 8 });

    expect(second).toEqual(first);
    expect(other.analysisText).not.toBe(first.analysisText);
  });

  it("parses through the real snapshot and formatting schemas", () => {
    const doc = buildSyntheticDocument({ words: 1_200, seed: 3 });
    expect(() => snapshotFromDoc(doc)).not.toThrow();
    expect(() => FormattingSnapshotSchema.parse(doc.formatting)).not.toThrow();

    const nodeById = new Map(doc.nodes.map((node: DocumentNode) => [node.nodeId, node]));
    doc.nodes.forEach((node) => {
      const range = node.sourceRange;
      expect(range?.startOffset).toBeDefined();
      expect(range?.endOffset).toBeDefined();
      expect(doc.analysisText.slice(range?.startOffset, range?.endOffset)).toBe(node.text);
      expect(range?.rawStartOffset).toBe(range?.startOffset);
      expect(range?.rawEndOffset).toBe(range?.endOffset);
    });
    doc.formatting.paragraphs.forEach((paragraph) => {
      const node = nodeById.get(paragraph.nodeId ?? "");
      expect(node).toBeDefined();
      expect(node?.text).toBe(paragraph.text);
    });
  });

  it("meets the 5,000- and 50,000-word size targets within ±5%", () => {
    const small = buildSyntheticDocument({ words: SYNTHETIC_PRESETS.small, seed: 1 });
    const large = buildSyntheticDocument({ words: SYNTHETIC_PRESETS.large, seed: 1 });

    expect(countWords(small.analysisText)).toBeGreaterThanOrEqual(4_750);
    expect(countWords(small.analysisText)).toBeLessThanOrEqual(5_250);
    expect(countWords(large.analysisText)).toBeGreaterThanOrEqual(47_500);
    expect(countWords(large.analysisText)).toBeLessThanOrEqual(52_500);
  }, 30_000);

  it("mixes headings, body paragraphs, lists, tables, captions, quotes and variants", () => {
    const doc = buildSyntheticDocument({ words: 5_000, seed: 5, variantRate: 0.3, quoteRate: 0.4 });
    const types = new Set(doc.nodes.map((node) => node.type));
    expect(types.has("heading")).toBe(true);
    expect(types.has("paragraph")).toBe(true);
    expect(types.has("listItem")).toBe(true);
    expect(types.has("caption")).toBe(true);
    expect(types.has("table")).toBe(true);

    const styles = nodeStyles(doc);
    expect(styles).toContain("Heading 1");
    expect(styles).toContain("Heading 2");
    expect(styles).toContain("Heading 3");
    expect(styles).toContain("Caption");
    expect(doc.analysisText).toContain('The record states "');
    expect(doc.analysisText).toContain("organisation");
    expect(doc.analysisText).toContain("organization");
    expect((doc.formatting.tables ?? []).length).toBeGreaterThan(0);
  });

  it("changes only the addressed block and keeps offsets aligned in editBlock", () => {
    const doc = buildSyntheticDocument({ words: 1_000, seed: 11 });
    const index = 4;
    const targetParagraph = doc.formatting.paragraphs[index];
    const targetNodeId = targetParagraph?.nodeId;
    expect(targetNodeId).toBeDefined();
    const originalTexts = doc.formatting.paragraphs.map((paragraph) => paragraph.text);
    const newText = "Replacement block text for the edit simulation.";

    const updated = editBlock(doc, index, newText);

    expect(doc.formatting.paragraphs[index]?.text).toBe(originalTexts[index]);
    expect(updated.formatting.paragraphs[index]?.text).toBe(newText);
    updated.formatting.paragraphs.forEach((paragraph, position) => {
      if (position !== index) expect(paragraph.text).toBe(originalTexts[position]);
    });
    expect(updated.analysisText).toContain(newText);
    expect(updated.analysisText).not.toContain(originalTexts[index] ?? "");
    updated.nodes.forEach((node) => {
      const range = node.sourceRange;
      expect(updated.analysisText.slice(range?.startOffset, range?.endOffset)).toBe(node.text);
    });
    expect(updated.nodes.length).toBe(doc.nodes.length);
    expect(updated.formatting.paragraphs.length).toBe(doc.formatting.paragraphs.length);
    expect(() => snapshotFromDoc(updated)).not.toThrow();
  });

  it("rejects an out-of-range block index", () => {
    const doc = buildSyntheticDocument({ words: 300, seed: 2 });
    expect(() => editBlock(doc, 999, "text")).toThrow(RangeError);
  });
});

describe("performance budget helpers", () => {
  it("measureMedian runs the function the requested number of times", async () => {
    let calls = 0;
    const median = await measureMedian(() => {
      calls += 1;
    }, 4);
    expect(calls).toBe(4);
    expect(Number.isFinite(median)).toBe(true);
    expect(median).toBeGreaterThanOrEqual(0);
  });

  it("measureMedian rejects a non-positive run count", async () => {
    await expect(measureMedian(() => undefined, 0)).rejects.toThrow(RangeError);
  });

  it("expectWithinBudget passes within tolerance and names the stage on failure", () => {
    vi.stubEnv("npm_lifecycle_event", "test");
    expect(() => expectWithinBudget(10, 100, 2, "structure map")).not.toThrow();
    expect(() => expectWithinBudget(200, 100, 2, "structure map")).not.toThrow();
    expect(() => expectWithinBudget(250, 100, 2, "structure map")).toThrow(
      /structure map.*median 250\.00 ms.*budget 100\.00 ms.*tolerance \(200\.00 ms\)/,
    );
  });

  it("records but does not enforce in the coverage run", () => {
    vi.stubEnv("npm_lifecycle_event", "test:coverage");
    expect(() => expectWithinBudget(10_000, 1, 2, "coverage run")).not.toThrow();
  });

  it("honours TF_PERF=skip locally", () => {
    const previous = process.env.TF_PERF;
    process.env.TF_PERF = "skip";
    try {
      expect(perfGuardsSkipped()).toBe(true);
      expect(() => expectWithinBudget(10_000, 1, 2, "skipped stage")).not.toThrow();
    } finally {
      if (previous === undefined) delete process.env.TF_PERF;
      else process.env.TF_PERF = previous;
    }
  });
});

describe("countUserEvents", () => {
  it("counts wrapped user-event calls and resets the count", async () => {
    const button = document.createElement("button");
    document.body.appendChild(button);
    try {
      const counter = countUserEvents();
      expect(counter.count).toBe(0);
      await counter.user.click(button);
      expect(counter.count).toBe(1);
      counter.reset();
      expect(counter.count).toBe(0);
      await counter.user.keyboard("{Enter}");
      expect(counter.count).toBe(1);
    } finally {
      button.remove();
    }
  });
});
