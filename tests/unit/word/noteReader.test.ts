/**
 * Reading notes behind the user's switch (EN-6). The host is a double, not Word: it shows
 * what is asked for and what is never called, not that Word answers this way.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import {
  createGovernanceProfile,
  GovernanceProfileSchema,
  ScopePolicySchema,
} from "../../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../../src/core/domain/ResolvedPolicy";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";
import {
  __resetRefusedCapabilities,
  acquireAnalysisContext,
} from "../../../src/word/analysisAcquisition";
import { markPlace, navigateToNote } from "../../../src/word/noteReader";
import { attachOfficeLoad } from "../../fixtures/officeLoad";

const CAPABILITIES = { hostName: "Word", hostVersion: "16" } as unknown as AnalysisCapabilities;
const PARAGRAPHS = ["The cost was £45,000.", "The works stopped.", "The works stopped."];

interface HostOptions {
  readonly supported?: boolean;
  /** Fail the request that reads the notes' text. */
  readonly refuse?: boolean;
  readonly noIds?: boolean;
}

function install({ supported = true, refuse = false, noIds = false }: HostOptions = {}) {
  const asked: string[] = [];
  const written = vi.fn();
  const selected = vi.fn();
  let reading = false;
  const loadable = <T extends object>(target: T, name = "") =>
    attachOfficeLoad(target, (property) => asked.push(`${name}${property}`));

  let cursor = 0;
  const items = PARAGRAPHS.map((text, i) => {
    const start = cursor;
    cursor += text.length + 1;
    return loadable({
      text,
      ...(noIds ? {} : { uniqueLocalId: `id-${i}` }),
      getRange: () => loadable({ start, end: start + text.length }),
    });
  });
  const noteOn = (paragraph: number, before: string, text: string) => ({
    body: {
      getReviewedText: () => {
        reading = true;
        return { value: text };
      },
      getRange: () => ({ select: selected }),
      insertText: written,
      clear: written,
    },
    delete: written,
    reference: {
      getRange: () => ({}),
      paragraphs: {
        getFirst: () =>
          loadable({
            text: PARAGRAPHS[paragraph],
            ...(noIds ? {} : { uniqueLocalId: `id-${paragraph}` }),
            getRange: () => ({ expandTo: () => loadable({ text: before }) }),
          }),
      },
    },
  });
  const body = loadable({
    text: PARAGRAPHS.join("\r"),
    paragraphs: loadable({ items }),
    getReviewedText: () => ({ value: PARAGRAPHS.join("\r") }),
    footnotes: loadable(
      { items: [noteOn(0, "The cost was £45,000.", "\u0002 £30,000 + £12,000 = £42,000.\r")] },
      "footnotes/",
    ),
    endnotes: loadable({ items: [noteOn(1, "The works stopped.", "Ibid.")] }, "endnotes/"),
  });
  const context = {
    document: { id: "doc-1", body },
    requirements: {
      isSetSupported: (_set: string, version: string) => supported || version !== "1.5",
    },
    sync: vi.fn(async () => {
      if (reading && refuse) throw new Error("GeneralException");
      reading = false;
    }),
  };
  (globalThis as { Word?: unknown }).Word = {
    run: async <T>(func: (value: unknown) => Promise<T>): Promise<T> => func(context),
  };
  return { asked, written, selected };
}

async function scan(checkNotesAgainstText: boolean, protectFootnotes = false) {
  const profile = createEmptyProfile("House");
  const base = createGovernanceProfile(profile);
  const policy = GovernanceProfileSchema.parse({
    ...base,
    scope: { ...base.scope, checkNotesAgainstText },
    protection: { ...base.protection, protectFootnotes },
  });
  const context = await acquireAnalysisContext({ profile, policy, capabilities: CAPABILITIES });
  const report = await runDeterministicReview({
    context,
    resolvedPolicy: resolveResolvedPolicy(profile, policy),
  });
  return { context, report, found: report.findings.filter((f) => f.ruleId === "integrity/notes") };
}

describe("the footnote switch", () => {
  beforeEach(() => __resetRefusedCapabilities());

  it("reads no note at all while it is off, which is how it starts", async () => {
    const { asked } = install();
    const { context, report } = await scan(ScopePolicySchema.parse({}).checkNotesAgainstText);

    expect(asked.filter((name) => /notes/u.test(name))).toEqual([]);
    expect(context.notes).toBeUndefined();
    expect(report.notes).toMatchObject({ status: "off", read: 0 });
  });

  it("does not take the old setting, which did nothing, as a yes", () => {
    const saved = ScopePolicySchema.parse({ includeFootnotesEndnotes: true });
    expect(saved.checkNotesAgainstText).toBe(false);
    expect(saved).not.toHaveProperty("includeFootnotesEndnotes");
  });

  it("reads and compares notes when on, even when they are protected, and writes nothing", async () => {
    const { written } = install();
    const { context, report, found } = await scan(true, true);

    expect(found.map(({ message }) => message)).toEqual([
      "Footnote 1 works out £42,000; the text gives £45,000.",
      "Endnote 1 says “Ibid.”, but no endnote comes before it.",
    ]);
    expect(report.notes).toMatchObject({ status: "read", read: 2, differs: 2 });
    expect(found.every((f) => f.deterministic?.correctionAvailable === false)).toBe(true);
    expect(written).not.toHaveBeenCalled();
    // Apart from the text, so nothing that reads the text can restyle or send them.
    expect(JSON.stringify([context.snapshot, context.text])).not.toContain("£42,000");
  });

  it.each([
    ["is too old", { supported: false }],
    ["refuses the request", { refuse: true }],
  ])("keeps the rest of the scan when Word %s", async (_label, options) => {
    install(options);
    const { context, report } = await scan(true);

    expect(context.notes).toBeNull();
    expect(report.notes?.status).toBe("unavailable");
    expect(context.nodes.filter(({ type }) => type === "paragraph")).toHaveLength(3);
  });

  it("places a note by its paragraph's text only where that text is unique", async () => {
    install({ noIds: true });
    const { report, found } = await scan(true);

    expect(found.map(({ message }) => message)).toEqual([
      "Footnote 1 works out £42,000; the text gives £45,000.",
    ]);
    expect(report.notes).toMatchObject({ read: 2, unclear: 1 });
  });
});

describe("finding the mark and the note", () => {
  it("follows the mark past a tracked deletion", () => {
    expect(markPlace("The cost", "The cost was £5.")).toBe(8);
    expect(
      markPlace(
        "The old cost of all the drainage works was £5",
        "The cost of all the drainage works was £5.",
      ),
    ).toBe(41);
    expect(markPlace("Something else", "The cost was £5.")).toBeUndefined();
  });

  it("selects the note, and says so when there is none", async () => {
    const { selected } = install();
    expect((await navigateToNote({ kind: "footnote", index: 0 })).navigated).toBe(true);
    expect(selected).toHaveBeenCalledOnce();
    expect((await navigateToNote({ kind: "footnote", index: 7 })).navigated).toBe(false);
  });
});
