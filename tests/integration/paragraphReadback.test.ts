// @vitest-environment jsdom
/**
 * Reading a whole-paragraph change back from a host that keeps deleted text.
 *
 * Measured in Word 16.0.20625: after a tracked replacement, `Paragraph.text` and
 * the paragraph's own `getReviewedText("Current")` both read new text + old text.
 * Only the body's `getReviewedText("Current")` leaves the deletion out, and even that
 * keeps one which follows inserted text at the very start of the body. The double
 * models both, and is not evidence about Word itself (ADR-0051).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Change } from "../../src/core/domain/Change";
import { createChangePlan } from "../../src/core/domain/ChangePlan";
import { wordParagraphNodeId } from "../../src/core/domain/DocumentSnapshot";
import { applyReviewedPlan } from "../../src/reformat/orchestrator";
import { applyApprovedSemanticRevision } from "../../src/reformat/semanticApply";
import { hashText } from "../../src/shared/utils/text";
import { getStructuredSnapshot } from "../../src/word/documentReader";
import { setStage01Passed } from "../../src/word/revisionAdapter";

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  probeWordCapabilities: async () => ({
    supportsInsertText: true,
    supportsReplaceText: true,
    supportsRevisions: true,
    supportsRangedReplacement: true,
    supportsParagraphResolution: true,
    supportsTrackedChangeInspection: true,
    hostName: "Word",
    hostVersion: "16.0",
  }),
}));

const BEFORE = "The first paragraph stays as it is.";
const ORIGINAL = "The meeting was held by the team in order to discuss the plan.";
const REVISED = "The team met to discuss the plan.";
const AFTER = "The last paragraph stays as well.";

/** What a paragraph holds now, and what a tracked revision marked as deleted. */
interface Held {
  current: string;
  deleted: string;
}
/** How the host carries out the replacement it was asked for. */
type Write = (paragraphs: Held[], target: number, text: string) => void;

const lands: Write = (paragraphs, target, text) => {
  const held = paragraphs[target]!;
  paragraphs[target] = { current: text, deleted: held.current };
};

const put =
  (offset: number, held: (text: string) => Held): Write =>
  (paragraphs, target, text) => {
    paragraphs[target + offset] = held(text);
  };

/** Office.js `load` takes one argument and drops the rest, so a second one fails here. */
function load(_properties?: unknown, ...extra: unknown[]): void {
  if (extra.length > 0) throw new Error("load takes a single argument");
}

interface HostOptions {
  /** Whether the body serves its accept-all view. */
  bodyReview?: boolean;
  texts?: readonly string[];
}

function installHost(write: Write, options: HostOptions = {}) {
  const { bodyReview = true, texts = [BEFORE, ORIGINAL, AFTER] } = options;
  const paragraphs: Held[] = texts.map((current) => ({ current, deleted: "" }));
  const raw = (index: number): string =>
    `${paragraphs[index]!.current}${paragraphs[index]!.deleted}`;
  const startOf = (index: number): number =>
    paragraphs.slice(0, index).reduce((sum, _held, before) => sum + raw(before).length + 1, 0);
  /** The double writes a paragraph's new text before its deleted text, as Word does. */
  const revisions = () =>
    paragraphs.flatMap(({ current, deleted }, index) => {
      if (deleted === "") return [];
      const start = startOf(index);
      const middle = start + current.length;
      const revision = (type: string, text: string, from: number) => ({
        type,
        text,
        author: "Test Author",
        date: null,
        load,
        getRange: () => ({ start: from, end: from + text.length, load }),
      });
      return [
        ...(current === "" ? [] : [revision("Added", current, start)]),
        revision("Deleted", deleted, middle),
      ];
    });
  const items = paragraphs.map((_held, index) => ({
    get text() {
      return raw(index);
    },
    uniqueLocalId: `p-${index}`,
    style: "Normal",
    styleBuiltIn: "Normal",
    isListItem: false,
    load,
    getReviewedText: () => ({ value: `${raw(index)}\r`, load }),
    getRange: () => ({
      get start() {
        return startOf(index);
      },
      get end() {
        return startOf(index) + raw(index).length;
      },
      get text() {
        return raw(index);
      },
      load,
      insertText: (text: string) => write(paragraphs, index, text),
    }),
  }));
  const body = {
    get text() {
      return paragraphs.map((_held, index) => raw(index)).join("\r");
    },
    load,
    paragraphs: { load, items },
    getTrackedChanges: () => ({ load, items: revisions() }),
    ...(bodyReview
      ? {
          getReviewedText: () => ({
            value: paragraphs
              .map(({ current }, index) =>
                index === 0 && current !== "" ? `${raw(0)}\r` : `${current}\r`,
              )
              .join(""),
            load,
          }),
        }
      : {}),
  };
  const context = {
    document: { id: "doc-1", changeTrackingMode: "Off", load, body },
    sync: async () => undefined,
  };
  (globalThis as { Word?: unknown }).Word = {
    run: <T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context),
  };
  return { rawText: () => body.text };
}

const rewrite = (index = 1) =>
  applyApprovedSemanticRevision({
    revision: {
      original: ORIGINAL,
      revised: REVISED,
      anchor: {
        documentId: "doc-1",
        nodeIds: [`p-${index}`],
        startOffset: -1,
        endOffset: -1,
        selectedText: ORIGINAL,
        selectionHash: hashText(ORIGINAL),
        capturedAt: "2026-12-29T09:00:00.000Z",
      },
      coversWholeParagraph: true,
      rationale: "Shorter.",
      actionable: true,
    },
  });

async function deleteParagraph() {
  const { contentHash, structuralHash } = await getStructuredSnapshot();
  const nodeId = wordParagraphNodeId("p-1");
  const change: Change = {
    id: "8b0f3c1e-5a51-4c39-9f0e-0d7f3f1f8a10",
    type: "deleteRange",
    range: { start: 1, end: 2, unit: "paragraph", target: { kind: "paragraph", index: 1, nodeId } },
    payload: {},
    rationale: "Not needed.",
    reversible: true,
    source: "user",
    risk: "none",
    approvalRequired: true,
    approvalState: "approved",
    precondition: { kind: "node", nodeId, expectedText: ORIGINAL },
  };
  const plan = createChangePlan(contentHash, "doc-1", [change], [], {
    schemaVersion: 2,
    documentId: "doc-1",
    contentHash,
    structuralHash,
  });
  return applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });
}

describe("reading back a whole-paragraph change", () => {
  const originalWord = (globalThis as { Word?: unknown }).Word;

  beforeEach(() => {
    window.localStorage.setItem("ToneForge.TrackedEditingEnabled", "true");
    setStage01Passed(false);
  });

  afterEach(() => {
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    (globalThis as { Word?: unknown }).Word = originalWord;
    setStage01Passed(false);
  });

  it("confirms a replacement whose old text is still in Paragraph.text", async () => {
    const host = installHost(lands);

    const result = await rewrite();

    expect(result.plan.changes[0]?.range.unit).toBe("paragraph");
    expect(host.rawText()).toBe(`${BEFORE}\r${REVISED}${ORIGINAL}\r${AFTER}`);
    expect(result.refusal).toBeNull();
    expect(result.verified).toBe(true);
  });

  it.each([
    ["the first paragraph", [ORIGINAL, AFTER]],
    ["the only paragraph", [ORIGINAL]],
  ])("confirms a replacement of %s", async (_name, texts) => {
    installHost(lands, { texts });

    const result = await rewrite(0);

    expect(result.refusal).toBeNull();
    expect(result.verified).toBe(true);
  });

  it("leaves the first paragraph unverified when its old text was only partly deleted", async () => {
    installHost(
      put(0, (text) => ({
        current: `${text}${ORIGINAL.slice(0, 11)}`,
        deleted: ORIGINAL.slice(11),
      })),
      { texts: [ORIGINAL, AFTER] },
    );

    const result = await rewrite(0);

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
  });

  it("confirms a deletion whose text is still in Paragraph.text", async () => {
    installHost(lands);

    const result = await deleteParagraph();

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(true);
  });

  it.each<[string, Write]>([
    ["nothing was written", () => undefined],
    [
      "only part of the new text was written",
      put(0, (text) => ({ current: text.slice(0, 12), deleted: ORIGINAL })),
    ],
    [
      "only part of the old text was deleted",
      put(0, (text) => ({
        current: `${text}${ORIGINAL.slice(0, 11)}`,
        deleted: ORIGINAL.slice(11),
      })),
    ],
    [
      "the old text was not deleted at all",
      put(0, (text) => ({ current: `${text}${ORIGINAL}`, deleted: "" })),
    ],
    [
      "different text was written",
      put(0, () => ({ current: "The team met to drop the plan.", deleted: ORIGINAL })),
    ],
    [
      "the old text was deleted and nothing was inserted",
      put(0, () => ({ current: "", deleted: ORIGINAL })),
    ],
    ["the next paragraph was replaced", put(1, (text) => ({ current: text, deleted: AFTER }))],
  ])("leaves the replacement unverified when %s", async (_name, write) => {
    installHost(write);

    const result = await rewrite();

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.refusal).toBe("Readback did not match the planned paragraph text change.");
  });

  it.each<[string, Write]>([
    ["nothing was deleted", () => undefined],
    [
      "only part was deleted",
      put(0, () => ({ current: ORIGINAL.slice(0, 11), deleted: ORIGINAL.slice(11) })),
    ],
  ])("leaves the deletion unverified when %s", async (_name, write) => {
    installHost(write);

    const result = await deleteParagraph();

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.verificationError).toBe("Readback did not show the planned paragraph deletion.");
  });

  it("leaves the replacement unverified when the body has no accept-all view", async () => {
    installHost(lands, { bodyReview: false });

    const result = await rewrite();

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.refusal).toMatch(/getReviewedText/);
  });
});
