import { describe, expect, it, vi } from "vitest";
import { collectVariantTally } from "../../../../src/rules/variants/tally";
import type { VariantTallyContext } from "../../../../src/rules/variants/types";
import { literalScanner, makeNode } from "./fixtures";

function plainContext(nodes: ReturnType<typeof makeNode>[], text: string): VariantTallyContext {
  return {
    context: {
      identity: {
        fullText: text,
        analysisText: text,
        analysisStart: 0,
      },
    },
    examinedNodes: nodes,
  };
}

describe("collectVariantTally", () => {
  it("maps scanner hits to absolute offsets and counts forms", () => {
    const text = "The organization met the organisation.";
    const node = makeNode(text, 0);
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
      ["organisation", "organisation"],
    ]);
    const tally = collectVariantTally(plainContext([node], text), [scanner]);

    expect(tally.groups).toHaveLength(1);
    const group = tally.groups[0];
    expect(group?.family).toBe("spelling");
    expect(group?.groupKey).toBe("spelling:organization");
    expect(group?.exemptCount).toBe(0);
    expect(group?.forms.map((form) => [form.formId, form.count])).toEqual([
      ["organization", 1],
      ["organisation", 1],
    ]);
    expect(group?.occurrences).toHaveLength(2);
    expect(group?.occurrences[0]).toMatchObject({
      nodeId: "node-0",
      nodeStart: 4,
      nodeEnd: 16,
      documentStart: 4,
      documentEnd: 16,
      text: "organization",
    });
    expect(group?.occurrences[1]).toMatchObject({
      nodeStart: 25,
      nodeEnd: 37,
      text: "organisation",
    });
    expect(tally.nonExemptCount).toBe(2);
    expect(tally.exemptCount).toBe(0);
    expect(tally.unsupportedCount).toBe(0);
  });

  it("memoises node-local scanner hits by nodes and scanner-registry identity", () => {
    const text = "organization organisation";
    const node = makeNode(text, 0);
    const base = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
      ["organisation", "organisation"],
    ]);
    const scan = vi.fn(base.scan);
    const scanner = { ...base, scan };
    const context = plainContext([node], text);
    const registry = [scanner];

    const first = collectVariantTally(context, registry);
    const second = collectVariantTally(context, registry);
    expect(scan).toHaveBeenCalledTimes(1);
    expect(first.occurrences).toEqual(second.occurrences);
    expect(first).not.toBe(second);
  });

  it("re-maps offsets and re-applies exemptions on each run", () => {
    const node = makeNode("organization", 0);
    const text = "organization";
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
    ]);
    const context = plainContext([node], text);
    const registry = [scanner];
    const first = collectVariantTally(context, registry);
    expect(first.occurrences[0]?.documentStart).toBe(0);

    if (node.sourceRange !== undefined) {
      node.sourceRange.startOffset = 10;
      node.sourceRange.endOffset = 22;
    }
    const mutableIdentity = context.context.identity as {
      fullText: string;
      analysisText: string;
    };
    mutableIdentity.fullText = `${" ".repeat(10)}${text}`;
    mutableIdentity.analysisText = mutableIdentity.fullText;
    const second = collectVariantTally(context, registry, {
      exceptions: { spelling: ["organization"] },
    });
    expect(second.occurrences[0]?.documentStart).toBe(10);
    expect(second.occurrences[0]?.exempt).toBe("configuredException");
    expect(second.nonExemptCount).toBe(0);
    expect(second.exemptCount).toBe(1);
  });

  it("excludes exempt occurrences from forms and reports reason counts", () => {
    const text = 'The organization said "organization" and organization.';
    const nodes = [makeNode(text, 0)];
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
    ]);
    const tally = collectVariantTally(plainContext(nodes, text), [scanner]);
    const group = tally.groups[0];
    expect(group?.forms).toEqual([expect.objectContaining({ formId: "organization", count: 2 })]);
    expect(tally.exemptCount).toBe(1);
    expect(tally.exemptionCounts.quoted).toBe(1);
    expect(tally.nonExemptCount).toBe(2);
    expect(group?.exemptCount).toBe(1);
  });

  it("exempts protected nodes and configured exceptions", () => {
    const text = "organization organization";
    const nodes = [makeNode(text, 0, { includedInGovernance: false })];
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
    ]);
    const tally = collectVariantTally(plainContext(nodes, text), [scanner], {
      exceptions: { spelling: ["organization"] },
    });
    expect(tally.nonExemptCount).toBe(0);
    expect(tally.exemptCount).toBe(2);
    expect(tally.exemptionCounts.protected).toBe(2);
  });

  it("marks unmappable and mismatched occurrences unsupported instead of guessing", () => {
    const text = "organization";
    const withoutRange = makeNode(text, 0, { nodeId: "no-range", omitSourceRange: true });
    const wrongSlice = makeNode(text, 0, { nodeId: "wrong-slice" });
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
    ]);
    const tally = collectVariantTally(plainContext([withoutRange], text), [scanner]);
    expect(tally.nonExemptCount).toBe(0);
    expect(tally.unsupportedCount).toBe(1);

    const mismatch = collectVariantTally(plainContext([wrongSlice], "xxxxxxxxxxxx"), [scanner]);
    expect(mismatch.nonExemptCount).toBe(0);
    expect(mismatch.unsupportedCount).toBe(1);
  });

  it("keeps first appearance order for ties in form counts", () => {
    const text = "organisation organization";
    const node = makeNode(text, 0);
    const scanner = literalScanner("spelling", "spelling:organization", [
      ["organization", "organization"],
      ["organisation", "organisation"],
    ]);
    const tally = collectVariantTally(plainContext([node], text), [scanner]);
    expect(tally.groups[0]?.forms.map((form) => form.formId)).toEqual([
      "organisation",
      "organization",
    ]);
  });
});
