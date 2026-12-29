// @vitest-environment jsdom
/**
 * Reading back a change to part of a paragraph.
 *
 * A selection is held in Word's own positions, which count tracked deletions. After the
 * write the raw text holds the new words and the old ones, so the change is checked in
 * the accept-all view. The double follows what Word 16.0.20625 served, and is not
 * evidence about Word itself (ADR-0051).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Change } from "../../src/core/domain/Change";
import { createChangePlan } from "../../src/core/domain/ChangePlan";
import { applyReviewedPlan } from "../../src/reformat/orchestrator";
import { getStructuredSnapshot } from "../../src/word/documentReader";
import * as revisionAdapter from "../../src/word/revisionAdapter";

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  probeWordCapabilities: async () => ({
    supportsInsertText: true,
    supportsReplaceText: true,
    supportsRevisions: true,
    supportsRangedReplacement: true,
    supportsTrackedChangeInspection: true,
    hostName: "Word",
    hostVersion: "16.0",
  }),
}));

/** A stretch of the body: kept, inserted, deleted, or counted by Word but not in its text. */
interface Run {
  kind: "kept" | "Added" | "Deleted" | "hidden";
  text: string;
}
const kept = (text: string): Run => ({ kind: "kept", text });
const added = (text: string): Run => ({ kind: "Added", text });
const deleted = (text: string): Run => ({ kind: "Deleted", text });
const hidden = (text: string): Run => ({ kind: "hidden", text });

function load(_properties?: unknown, ...extra: unknown[]): void {
  if (extra.length > 0) throw new Error("load takes a single argument");
}

const textOf = (runs: readonly Run[], leaveOut: readonly Run["kind"][]): string =>
  runs
    .filter(({ kind }) => !leaveOut.includes(kind))
    .map(({ text }) => text)
    .join("");

/** Word keeps a deletion that only inserted text comes before (ADR-0175). */
function reviewedText(runs: readonly Run[]): string {
  const shown = runs.filter(({ kind }) => kind !== "hidden");
  const quirk = shown[0]?.kind === "Added" && shown[1]?.kind === "Deleted" ? shown[1] : undefined;
  return `${shown
    .filter((run) => run.kind !== "Deleted" || run === quirk)
    .map(({ text }) => text)
    .join("")}\r`;
}

function installHost(initial: readonly Run[]) {
  const state = { runs: initial };
  const positions = () => {
    let at = 0;
    return state.runs.map((run) => {
      const start = at;
      at += run.text.length;
      return { ...run, start, end: at };
    });
  };
  const paragraphs = () => {
    let start = 0;
    return textOf(state.runs, [])
      .split("\r")
      .map((counted, index) => {
        const from = start;
        start += counted.length + 1;
        const range = { start: from, end: from + counted.length, load };
        const text = textOf(state.runs, ["hidden"]).split("\r")[index] ?? "";
        return { text, uniqueLocalId: `p-${index}`, style: "Normal", load, getRange: () => range };
      });
  };
  const body = {
    get text() {
      return textOf(state.runs, ["hidden"]);
    },
    load,
    paragraphs: {
      load,
      get items() {
        return paragraphs();
      },
    },
    getReviewedText: () => ({ value: reviewedText(state.runs), load }),
    getTrackedChanges: () => ({
      load,
      items: positions()
        .filter(({ kind }) => kind === "Added" || kind === "Deleted")
        .map(({ kind, text, start, end }) => ({
          type: kind,
          text,
          load,
          getRange: () => ({ start, end, load }),
        })),
    }),
  };
  const context = {
    document: { id: "doc-1", body },
    requirements: { isSetSupported: () => true },
    sync: async () => undefined,
  };
  (globalThis as { Word?: unknown }).Word = {
    run: <T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context),
  };
  return state;
}

const OLD = "was held by the team";
const NEW = "took place";

/** Apply `NEW` over `OLD`, selected where Word counts it, and leave the body as `after`. */
async function applyOver(
  before: readonly Run[],
  after: readonly Run[],
  type: "replaceText" | "deleteRange" = "replaceText",
) {
  const host = installHost(before);
  const { contentHash, structuralHash } = await getStructuredSnapshot();
  const start = textOf(before, []).indexOf(OLD);
  const change: Change = {
    id: "8b0f3c1e-5a51-4c39-9f0e-0d7f3f1f8a10",
    type,
    range: { start, end: start + OLD.length, unit: "character", coordinateSpace: "raw" },
    payload: type === "deleteRange" ? {} : { text: NEW },
    rationale: "Shorter.",
    reversible: true,
    source: "ai",
    risk: "none",
    approvalRequired: true,
    approvalState: "approved",
    precondition: { kind: "text", expectedText: OLD },
  };
  const plan = createChangePlan(contentHash, "doc-1", [change], [], {
    schemaVersion: 2,
    documentId: "doc-1",
    contentHash,
    structuralHash,
  });
  vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
    host.runs = after;
    return { results: [{ changeId: change.id, applied: true }], tracking: { managed: true } };
  });
  const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });
  expect(result.applied).toBe(true);
  return result;
}

const LEAD = kept("First paragraph.\rThe meeting ");
const TAIL = kept(" on Monday.\rLast paragraph.");

describe("reading back a change to part of a paragraph", () => {
  const originalWord = (globalThis as { Word?: unknown }).Word;

  beforeEach(() => window.localStorage.setItem("ToneForge.TrackedEditingEnabled", "true"));

  afterEach(() => {
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    (globalThis as { Word?: unknown }).Word = originalWord;
    revisionAdapter.setStage01Passed(false);
    vi.restoreAllMocks();
  });

  const written = [added(NEW), deleted(OLD)];
  const earlier = [
    kept("First "),
    added("new "),
    deleted("old "),
    kept("paragraph.\rThe meeting "),
  ];
  const contents = [hidden("\u0013TOC \\o\u0014"), kept("Contents\r"), LEAD];

  it.each<[string, Run[], Run[]]>([
    ["in the middle of a paragraph", [LEAD, kept(OLD), TAIL], [LEAD, ...written, TAIL]],
    ["at the start of the document", [kept(OLD), TAIL], [...written, TAIL]],
    [
      "after an earlier tracked change",
      [...earlier, kept(OLD), TAIL],
      [...earlier, ...written, TAIL],
    ],
    [
      "after a contents list, whose code Word counts",
      [...contents, kept(OLD), TAIL],
      [...contents, ...written, TAIL],
    ],
  ])("confirms a replacement %s", async (_name, before, after) => {
    const result = await applyOver(before, after);

    expect(result.verificationError).toBeUndefined();
    expect(result.verified).toBe(true);
  });

  it("confirms a deletion", async () => {
    const result = await applyOver(
      [LEAD, kept(OLD), TAIL],
      [LEAD, deleted(OLD), TAIL],
      "deleteRange",
    );

    expect(result.verified).toBe(true);
  });

  it.each<[string, Run[]]>([
    ["nothing was written", [LEAD, kept(OLD), TAIL]],
    ["only part of the new text was written", [LEAD, added("took"), deleted(OLD), TAIL]],
    [
      "only part of the old text was deleted",
      [LEAD, added(NEW), kept("was held "), deleted("by the team"), TAIL],
    ],
    ["the old text was not deleted", [LEAD, added(NEW), kept(OLD), TAIL]],
    ["other text was written", [LEAD, added("was dropped"), deleted(OLD), TAIL]],
    ["the old text was only deleted", [LEAD, deleted(OLD), TAIL]],
    [
      "it was written elsewhere",
      [kept("First "), added(NEW), kept("paragraph.\rThe meeting "), kept(OLD), TAIL],
    ],
  ])("leaves a replacement unverified when %s", async (_name, after) => {
    const result = await applyOver([LEAD, kept(OLD), TAIL], after);

    expect(result.verified).toBe(false);
    expect(result.verificationError).toMatch(/^Readback /);
  });

  it("leaves a deletion unverified when nothing was deleted", async () => {
    const body = [LEAD, kept(OLD), TAIL];

    const result = await applyOver(body, body, "deleteRange");

    expect(result.verified).toBe(false);
  });

  it("leaves a selection that itself holds a tracked deletion unverified", async () => {
    const before = [LEAD, kept("was held "), deleted("by the "), kept("team"), TAIL];

    const result = await applyOver(before, [LEAD, ...written, TAIL]);

    expect(result.verified).toBe(false);
    expect(result.verificationError).toMatch(/could not place/);
  });
});
