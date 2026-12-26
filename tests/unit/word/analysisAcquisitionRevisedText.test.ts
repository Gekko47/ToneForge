/**
 * Node text in a paragraph that carries a tracked deletion.
 *
 * Real Word's `Paragraph.text` still includes the deleted runs, while node
 * offsets are accept-all offsets. Both have to be in the accept-all view, or a
 * word after the deletion slices to different characters and is dropped.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetPageSetupRefusal,
  __resetRefusedCapabilities,
  acquireAnalysisContext,
} from "../../../src/word/analysisAcquisition";
import { getStructuredSnapshot } from "../../../src/word/documentReader";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import { buildParagraphNodeId } from "../../../src/core/domain/DocumentSnapshot";
import { createEmptyProfile, StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";

const CAPABILITIES = { hostName: "Word", hostVersion: "16" } as unknown as AnalysisCapabilities;

const BRITISH = StyleProfileSchema.parse({
  ...createEmptyProfile("British"),
  variants: { spelling: { preferred: { ise: "a", our: "a" } } },
});

/** Each paragraph as the host serves it (`raw`) and as accept-all reads it. */
interface Served {
  raw: string;
  accepted: string;
  /** Whether the paragraph's range end counts its paragraph mark. */
  endIncludesMark?: boolean;
}

/** Office.js `load` takes one argument and drops the rest, so a second one fails here. */
function load(_properties?: unknown, ...extra: unknown[]): void {
  if (extra.length > 0) throw new Error("load takes a single argument");
}

function installHost(
  served: readonly Served[],
  reviewed = served.map((entry) => entry.accepted).join("\r"),
): void {
  let cursor = 0;
  const items = served.map(({ raw, endIncludesMark }) => {
    const start = cursor;
    cursor += raw.length + 1;
    const end = start + raw.length + (endIncludesMark ? 1 : 0);
    return { text: raw, load, getRange: () => ({ load, start, end }) };
  });
  const body = {
    text: served.map((entry) => entry.raw).join("\r"),
    load,
    paragraphs: { load, items },
    getReviewedText: () => ({ value: reviewed, load }),
  };
  const context = {
    document: { id: "doc-1", body },
    requirements: { isSetSupported: () => true },
    sync: vi.fn(async () => undefined),
  };
  (globalThis as { Word?: unknown }).Word = {
    run: <T>(func: (context: unknown) => Promise<T>): Promise<T> => func(context),
  };
}

const ACCEPTED = "The colour and organize and organize.";
const REVISED: Served = { raw: "The colorcolour and organize and organize.", accepted: ACCEPTED };

async function acquired() {
  return acquireAnalysisContext({ profile: BRITISH, capabilities: CAPABILITIES });
}

const paragraphs = <T extends { type: string }>(nodes: readonly T[]) =>
  nodes.filter((node) => node.type === "paragraph");

describe("node text after a tracked deletion", () => {
  beforeEach(() => {
    __resetRefusedCapabilities();
    __resetPageSetupRefusal();
  });

  it("finds every word after the deletion, at accept-all offsets", async () => {
    installHost([REVISED]);
    const context = await acquired();

    const report = await runDeterministicReview({ context });

    const hits = (report.variantOccurrences ?? []).filter((hit) => hit.text === "organize");
    expect(hits).toHaveLength(2);
    expect(
      hits.map((hit) => context.identity.fullText.slice(hit.documentStart, hit.documentEnd)),
    ).toEqual(["organize", "organize"]);
  });

  it("finds them in the final paragraph, whose range runs past the body text", async () => {
    // Measured in Word 16.0.20625: end 607 for a 606-character body.
    installHost([{ ...REVISED, endIncludesMark: true }], `${ACCEPTED}\r`);

    const report = await runDeterministicReview({ context: await acquired() });

    const hits = (report.variantOccurrences ?? []).filter((hit) => hit.text === "organize");
    expect(hits).toHaveLength(2);
  });

  it.each([
    ["analysis acquisition", async () => (await acquired()).nodes],
    ["the structured reader", async () => (await getStructuredSnapshot()).nodes],
  ])("gives accept-all paragraph text from %s", async (_name, read) => {
    installHost([
      { ...REVISED, endIncludesMark: true },
      { raw: "", accepted: "" },
      { raw: 'Say "no" plainly.', accepted: "Say plainly." },
      { raw: "Last one.", accepted: "Last one." },
    ]);

    const nodes = paragraphs(await read());

    expect(nodes.map((node) => node.text)).toEqual([ACCEPTED, "", "Say plainly.", "Last one."]);
    // Quotation marks that are only in deleted text protect nothing.
    expect(nodes[2]?.protectionReason).toBeUndefined();
    // The fallback id still comes from the raw text, as formatting builds it.
    expect(nodes[0]?.nodeId).toBe(buildParagraphNodeId({ index: 0, text: REVISED.raw }));
  });

  it.each([
    ["analysis acquisition", async () => (await acquired()).nodes],
    ["the structured reader", async () => (await getStructuredSnapshot()).nodes],
  ])("never hands %s part of a neighbouring paragraph", async (_name, read) => {
    // A wholly deleted paragraph, mark included, throws the offset walk off.
    installHost(
      [
        { raw: "Hello", accepted: "" },
        { raw: "Help", accepted: "Help" },
      ],
      "Help",
    );

    const nodes = paragraphs(await read());

    expect(nodes[1]?.text).toBe("Help");
  });
});
