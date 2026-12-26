import { afterEach, describe, expect, it, vi } from "vitest";
import { v4 as uuidv4 } from "uuid";
import { getStructuredSnapshot } from "../../../src/word/documentReader";
import { createWordHost, installWordHost } from "../../helpers/wordHost";
import { validatePlanBeforeApply } from "../../../src/word/revisionAdapter";
import {
  createGovernanceProfile,
  GovernanceProfileSchema,
  ProtectionPolicySchema,
  type GovernanceProfile,
} from "../../../src/core/domain/GovernanceProfile";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";
import { ChangeSchema } from "../../../src/core/domain/Change";
import type { DocumentNode } from "../../../src/core/domain/DocumentSnapshot";
import { createTestPlan } from "../../fixtures/changePlans";

let restoreHost: (() => void) | undefined;

afterEach(() => {
  restoreHost?.();
  restoreHost = undefined;
});

/*
 * OfficeMockObject treats arrays as raw values, so once `paragraphs.items` is
 * loaded the item's scalar fields (`text`, `style`) are not independently
 * load-gated. This suite uses the shared helper, but `paragraph.load` remains a
 * permissive `vi.fn()` and the file stays on the variadicLoadGuard allowlist.
 */
function installParagraphHost(text: string, style: string): void {
  const paragraph = {
    text,
    style,
    load: vi.fn(),
    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: text.length })),
  };
  restoreHost = installWordHost(
    createWordHost({
      context: {
        document: {
          body: {
            text,
            paragraphs: { items: [paragraph] },
          },
        },
      },
    }),
  );
}

function policyWith(overrides: Partial<GovernanceProfile["protection"]>): GovernanceProfile {
  const base = createGovernanceProfile(createEmptyProfile("House"));
  return GovernanceProfileSchema.parse({
    ...base,
    protection: ProtectionPolicySchema.parse({ ...base.protection, ...overrides }),
  });
}

function planFor(nodeId: string, text: string, start = 0) {
  const change = ChangeSchema.parse({
    id: uuidv4(),
    type: "replaceText",
    range: {
      start,
      end: start + 2,
      unit: "character",
      target: { kind: "paragraph", index: 0, nodeId },
    },
    payload: { text: "They" },
    rationale: "test protection refusal",
    reversible: true,
    source: "deterministic",
    risk: "none",
    approvalRequired: false,
    approvalState: "notRequired",
    dependsOn: [],
  });
  return createTestPlan("hash1", "doc1", [change], text);
}

describe("apply-time protection from the live structured snapshot", () => {
  const quotedText = 'He said "leave it alone".';

  it("refuses a change to quoted words, and only those, under the default policy", async () => {
    installParagraphHost(quotedText, "Normal");
    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");
    const refused = (start: number) =>
      validatePlanBeforeApply(
        planFor(paragraph?.nodeId ?? "", quotedText, start),
        false,
        snapshot.nodes,
        undefined,
        policyWith({}),
      ).some((problem) => problem.includes("targets protected range: quoted-text"));

    expect(refused(quotedText.indexOf("leave"))).toBe(true);
    expect(refused(0)).toBe(false);
  });

  it("accepts the same change only when quoted-text protection is off", async () => {
    installParagraphHost(quotedText, "Normal");
    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");

    const problems = validatePlanBeforeApply(
      planFor(paragraph?.nodeId ?? "", quotedText, quotedText.indexOf("leave")),
      false,
      snapshot.nodes,
      undefined,
      policyWith({ protectQuotedText: false }),
    );

    expect(problems.some((problem) => problem.includes("targets protected range"))).toBe(false);
  });

  it("refuses a change in a caption paragraph under the default policy", async () => {
    const captionText = "Figure 1. Results";
    installParagraphHost(captionText, "Caption");
    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");
    expect(paragraph?.protectionReason).toBe("caption");

    const problems = validatePlanBeforeApply(
      planFor(paragraph?.nodeId ?? "", captionText),
      false,
      snapshot.nodes,
      undefined,
      policyWith({}),
    );

    expect(problems.some((problem) => problem.includes("targets protected range"))).toBe(true);
  });

  it("accepts the same caption change only when caption protection is off", async () => {
    const captionText = "Figure 1. Results";
    installParagraphHost(captionText, "Caption");
    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");

    const problems = validatePlanBeforeApply(
      planFor(paragraph?.nodeId ?? "", captionText),
      false,
      snapshot.nodes,
      undefined,
      policyWith({ protectCaptions: false }),
    );

    expect(problems.some((problem) => problem.includes("targets protected range"))).toBe(false);
  });

  it("refuses when the apply-time node set is missing", () => {
    const problems = validatePlanBeforeApply(planFor("word-paragraph-p1", quotedText));

    expect(problems).toContainEqual(
      expect.stringContaining("Apply-time document node set is required"),
    );
  });

  it("refuses a change that resolves to no known document node", () => {
    const node = {
      nodeId: "word-paragraph-other",
      type: "paragraph" as const,
      text: quotedText,
      sourcePath: "body/paragraph/0",
      sourceRange: {
        nodeId: "word-paragraph-other",
        paragraphIndex: 0,
        structuralPath: "body/paragraph/0",
        startOffset: 0,
        endOffset: quotedText.length,
      },
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    };
    const problems = validatePlanBeforeApply(
      planFor("word-paragraph-missing", quotedText),
      false,
      [node],
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(expect.stringContaining("targets no resolvable document node"));
  });

  it("refuses a degraded body-only live snapshot", async () => {
    restoreHost = installWordHost(
      createWordHost({
        context: { document: { body: { text: quotedText } } },
      }),
    );
    const snapshot = await getStructuredSnapshot();
    expect(snapshot.nodes.map((node) => node.type)).toEqual(["body"]);

    const problems = validatePlanBeforeApply(
      planFor("word-paragraph-p1", quotedText),
      false,
      snapshot.nodes,
      undefined,
      policyWith({}),
    );

    expect(problems.some((problem) => problem.includes("node set is degraded"))).toBe(true);
  });
});

function rawNode(input: {
  nodeId: string;
  paragraphIndex: number;
  analysisStart: number;
  analysisEnd: number;
  rawStart?: number;
  rawEnd?: number;
  protectionReason?: string;
}): DocumentNode {
  const sourceRange: NonNullable<DocumentNode["sourceRange"]> = {
    nodeId: input.nodeId,
    paragraphIndex: input.paragraphIndex,
    structuralPath: `body/paragraph/${input.paragraphIndex}`,
    startOffset: input.analysisStart,
    endOffset: input.analysisEnd,
    ...(input.rawStart === undefined ? {} : { rawStartOffset: input.rawStart }),
    ...(input.rawEnd === undefined ? {} : { rawEndOffset: input.rawEnd }),
  };
  return {
    nodeId: input.nodeId,
    type: "paragraph",
    text: "aa",
    sourcePath: `body/paragraph/${input.paragraphIndex}`,
    sourceRange,
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
    ...(input.protectionReason === undefined ? {} : { protectionReason: input.protectionReason }),
  };
}

function rawChangePlan(
  range: { start: number; end: number; coordinateSpace?: "raw" | "reviewed" },
  overrides: { type?: "replaceText" | "insertText"; expectedText?: string } = {},
) {
  const change = ChangeSchema.parse({
    id: uuidv4(),
    type: overrides.type ?? "replaceText",
    range: { ...range, unit: "character" },
    payload: { text: "They" },
    rationale: "raw coordinate protection test",
    reversible: true,
    source: "ai",
    risk: "none",
    approvalRequired: false,
    approvalState: "approved",
    dependsOn: [],
    precondition: { kind: "text", expectedText: overrides.expectedText ?? "aa" },
  });
  return createTestPlan("hash1", "doc1", [change], "aaaaaaaa");
}

describe("apply-time protection in the raw coordinate space", () => {
  const quotedNode = rawNode({
    nodeId: "word-paragraph-quoted",
    paragraphIndex: 0,
    analysisStart: 0,
    analysisEnd: 10,
    rawStart: 10,
    rawEnd: 20,
    protectionReason: "quoted-text",
  });
  const normalNode = rawNode({
    nodeId: "word-paragraph-normal",
    paragraphIndex: 1,
    analysisStart: 10,
    analysisEnd: 20,
    rawStart: 20,
    rawEnd: 30,
  });
  const nodes = [quotedNode, normalNode];

  it("refuses a raw selection inside a protected paragraph before mutation", () => {
    const problems = validatePlanBeforeApply(
      rawChangePlan({ start: 12, end: 14, coordinateSpace: "raw" }),
      false,
      nodes,
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(
      expect.stringContaining("targets protected range: quoted-text"),
    );
  });

  it("accepts a raw tail selection that only overlaps inside the raw coordinate space", () => {
    const problems = validatePlanBeforeApply(
      rawChangePlan({ start: 26, end: 28, coordinateSpace: "raw" }),
      false,
      nodes,
      undefined,
      policyWith({}),
    );

    expect(problems.some((problem) => problem.includes("targets no resolvable"))).toBe(false);
    expect(problems.some((problem) => problem.includes("targets protected range"))).toBe(false);
  });

  it("treats zero-width raw point containment as inclusive at both boundaries", () => {
    const atProtectedStart = validatePlanBeforeApply(
      rawChangePlan(
        { start: 10, end: 10, coordinateSpace: "raw" },
        { type: "insertText", expectedText: "" },
      ),
      false,
      nodes,
      undefined,
      policyWith({}),
    );
    const atProtectedEnd = validatePlanBeforeApply(
      rawChangePlan(
        { start: 20, end: 20, coordinateSpace: "raw" },
        { type: "insertText", expectedText: "" },
      ),
      false,
      nodes,
      undefined,
      policyWith({}),
    );
    const atNormalInterior = validatePlanBeforeApply(
      rawChangePlan(
        { start: 25, end: 25, coordinateSpace: "raw" },
        { type: "insertText", expectedText: "" },
      ),
      false,
      nodes,
      undefined,
      policyWith({}),
    );
    const pastNormalEnd = validatePlanBeforeApply(
      rawChangePlan(
        { start: 31, end: 31, coordinateSpace: "raw" },
        { type: "insertText", expectedText: "" },
      ),
      false,
      nodes,
      undefined,
      policyWith({}),
    );

    expect(atProtectedStart.some((problem) => problem.includes("targets protected range"))).toBe(
      true,
    );
    expect(atProtectedEnd.some((problem) => problem.includes("targets protected range"))).toBe(
      true,
    );
    expect(atNormalInterior.some((problem) => problem.includes("targets no resolvable"))).toBe(
      false,
    );
    expect(atNormalInterior.some((problem) => problem.includes("targets protected range"))).toBe(
      false,
    );
    expect(pastNormalEnd).toContainEqual(
      expect.stringContaining("targets no resolvable document node"),
    );
  });

  it("fails closed when a node carries no raw offsets for a raw-space change", () => {
    const withoutRaw = rawNode({
      nodeId: "word-paragraph-no-raw",
      paragraphIndex: 0,
      analysisStart: 0,
      analysisEnd: 10,
    });
    const problems = validatePlanBeforeApply(
      rawChangePlan({ start: 2, end: 4, coordinateSpace: "raw" }),
      false,
      [withoutRaw],
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(expect.stringContaining("targets no resolvable document node"));
  });

  it("refuses an empty apply-time node set", () => {
    const problems = validatePlanBeforeApply(rawChangePlan({ start: 0, end: 2 }), false, []);

    expect(problems).toContainEqual(expect.stringContaining("node set is empty"));
  });

  it("validatePlanBeforeApply refuses section-unit and multi-paragraph ranges", () => {
    const sectionChange = ChangeSchema.parse({
      id: uuidv4(),
      type: "replaceText",
      range: { start: 0, end: 1, unit: "section" },
      payload: { text: "They" },
      rationale: "section range test",
      reversible: true,
      source: "deterministic",
      risk: "none",
      approvalRequired: false,
      approvalState: "notRequired",
      dependsOn: [],
      precondition: { kind: "text", expectedText: "aa" },
    });
    const multiParagraphChange = ChangeSchema.parse({
      id: uuidv4(),
      type: "replaceText",
      range: {
        start: 0,
        end: 2,
        unit: "paragraph",
        target: { kind: "paragraph", index: 0 },
      },
      payload: { text: "They" },
      rationale: "multi-paragraph range test",
      reversible: true,
      source: "deterministic",
      risk: "none",
      approvalRequired: false,
      approvalState: "notRequired",
      dependsOn: [],
      precondition: {
        kind: "node",
        nodeId: "word-paragraph-normal",
        expectedText: "aa",
      },
    });

    const sectionProblems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [sectionChange], "aaaaaaaa"),
      false,
      nodes,
      undefined,
      policyWith({}),
    );
    const multiProblems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [multiParagraphChange], "aaaaaaaa"),
      false,
      nodes,
      undefined,
      policyWith({}),
    );

    expect(sectionProblems).toContainEqual(expect.stringContaining("Section-unit range"));
    expect(multiProblems).toContainEqual(expect.stringContaining("Multi-paragraph range"));
  });
});

describe("apply-time protection for paragraph-unit identities", () => {
  const paragraphNodes = (): DocumentNode[] => [
    rawNode({
      nodeId: "word-paragraph-normal",
      paragraphIndex: 0,
      analysisStart: 0,
      analysisEnd: 10,
    }),
    rawNode({
      nodeId: "word-paragraph-protected",
      paragraphIndex: 1,
      analysisStart: 10,
      analysisEnd: 20,
      protectionReason: "quoted-text",
    }),
  ];

  function paragraphUnitChange(options: {
    target?: { kind: "paragraph"; index: number; nodeId?: string; structuralPath?: string };
    rangeStart?: number;
    preconditionNodeId?: string;
  }) {
    return ChangeSchema.parse({
      id: uuidv4(),
      type: "replaceText",
      range: {
        start: options.rangeStart ?? 1,
        end: (options.rangeStart ?? 1) + 1,
        unit: "paragraph",
        ...(options.target === undefined ? {} : { target: options.target }),
      },
      payload: { text: "They" },
      rationale: "paragraph-unit protection test",
      reversible: true,
      source: "ai",
      risk: "none",
      approvalRequired: false,
      approvalState: "approved",
      ...(options.preconditionNodeId === undefined
        ? {}
        : {
            precondition: {
              kind: "node",
              nodeId: options.preconditionNodeId,
              expectedText: "aa",
            },
          }),
    });
  }

  it("refuses a paragraph-unit change whose target index and node precondition name a protected paragraph", () => {
    const change = paragraphUnitChange({
      target: { kind: "paragraph", index: 1 },
      preconditionNodeId: "word-paragraph-protected",
    });

    const problems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [change], "aa".repeat(10)),
      false,
      paragraphNodes(),
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(
      expect.stringContaining("targets protected range: quoted-text"),
    );
  });

  it("resolves a paragraph-unit structuralPath to the protected node", () => {
    const change = paragraphUnitChange({
      target: { kind: "paragraph", index: 0, structuralPath: "body/paragraph/1" },
      preconditionNodeId: "word-paragraph-normal",
    });

    const problems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [change], "aa".repeat(10)),
      false,
      paragraphNodes(),
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(
      expect.stringContaining("targets protected range: quoted-text"),
    );
  });

  it("falls back to paragraph range.start when no paragraph target is supplied", () => {
    const change = paragraphUnitChange({
      rangeStart: 1,
      preconditionNodeId: "word-paragraph-normal",
    });

    const problems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [change], "aa".repeat(10)),
      false,
      paragraphNodes(),
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(
      expect.stringContaining("targets protected range: quoted-text"),
    );
  });

  it("refuses a paragraph-unit change whose identity cannot be resolved", () => {
    const change = paragraphUnitChange({
      target: { kind: "paragraph", index: 5 },
      preconditionNodeId: "word-paragraph-missing",
    });

    const problems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [change], "aa".repeat(10)),
      false,
      paragraphNodes(),
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(expect.stringContaining("targets no resolvable document node"));
  });

  it("fails closed when a paragraph index resolves ambiguously", () => {
    const duplicateIndexNodes = [
      ...paragraphNodes(),
      rawNode({
        nodeId: "word-paragraph-duplicate",
        paragraphIndex: 1,
        analysisStart: 20,
        analysisEnd: 30,
      }),
    ];
    const change = paragraphUnitChange({
      target: { kind: "paragraph", index: 1 },
      preconditionNodeId: "word-paragraph-normal",
    });

    const problems = validatePlanBeforeApply(
      createTestPlan("hash1", "doc1", [change], "aa".repeat(10)),
      false,
      duplicateIndexNodes,
      undefined,
      policyWith({}),
    );

    expect(problems).toContainEqual(expect.stringContaining("targets no resolvable document node"));
  });
});
