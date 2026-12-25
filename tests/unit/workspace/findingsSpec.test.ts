/**
 * Findings UX §10: the order of the list (A5), fixed and shifted items (A6) and
 * the source guard for `workspace/` (rule 5).
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { isMinor, orderItems } from "../../../src/taskpane/workspace/words";
import { sampleReviewItem } from "../../fixtures/reviewItems";

describe("list order", () => {
  it("puts priority first, then Substance, Tone, Style", () => {
    const ordered = orderItems([
      sampleReviewItem({ key: "style-low", engine: "style", priority: "low" }),
      sampleReviewItem({ key: "style-high", engine: "style", priority: "high" }),
      sampleReviewItem({ key: "tone-medium", engine: "tone", priority: "medium" }),
      sampleReviewItem({ key: "substance-medium", engine: "substance", priority: "medium" }),
      sampleReviewItem({ key: "substance-high", engine: "substance", priority: "high" }),
    ]);

    expect(ordered.map((item) => item.key)).toEqual([
      "substance-high",
      "style-high",
      "substance-medium",
      "tone-medium",
      "style-low",
    ]);
  });

  it("treats low and information items as minor for every engine", () => {
    for (const engine of ["style", "tone", "substance"] as const) {
      expect(isMinor(sampleReviewItem({ engine, priority: "low" }))).toBe(true);
      expect(isMinor(sampleReviewItem({ engine, priority: "medium" }))).toBe(false);
    }
  });
});

describe("work that survives a re-scan", () => {
  const anchored = (key: string, offset: number) =>
    sampleReviewItem({ key, engine: "style", anchor: { identity: "rule|node|text", offset } });

  it("keeps an item a verified apply settled, and counts it as resolved", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [anchored("a", 10)]);
    store.settle("a");
    store.setItems("style", []);

    expect(store.getStatus("a")).toBe("fixed");
    expect(store.counts()).toEqual({ open: 0, resolved: 1 });
  });

  it("does not count an item that merely vanished", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [anchored("a", 10)]);
    store.setItems("style", []);

    expect(store.counts()).toEqual({ open: 0, resolved: 0 });
  });

  it("keeps a skip when an edit above moves the text", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [anchored("a@10", 10)]);
    store.setStatus("a@10", "acknowledged");
    store.setItems("style", [anchored("a@60", 60)]);

    expect(store.getStatus("a@60")).toBe("acknowledged");
  });

  it("leaves both open when two are equally near", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [anchored("a@100", 100)]);
    store.setStatus("a@100", "acknowledged");
    store.setItems("style", [anchored("a@90", 90), anchored("a@110", 110)]);

    expect(store.counts()).toEqual({ open: 2, resolved: 0 });
  });
});

describe("the workspace source guard", () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sources(path);
      return /\.tsx?$/.test(name) ? [path] : [];
    });
  const files = sources("src/taskpane/workspace");

  it("uses no legacy stylesheet class", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => /className="tf-/.test(readFileSync(file, "utf8")))).toEqual([]);
  });

  it("never forbids wrapping without an ellipsis", () => {
    const offenders = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      return /whiteSpace:\s*"nowrap"/.test(source) && !/textOverflow:\s*"ellipsis"/.test(source);
    });
    expect(offenders).toEqual([]);
  });
});
