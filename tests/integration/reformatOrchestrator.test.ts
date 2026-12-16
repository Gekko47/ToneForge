/**
 * The orchestrator's remaining readback arms and its host probe.
 *
 * Spec §19 asks the post-apply report to say which change failed, and every
 * `verifyFormattingChange` arm is one answer to that. Only two of the six change
 * types had a case here, which meant a plan of four with one `setCharacterFormat`
 * among them reported nothing about it — the whole-plan `verify` was green while
 * a change was unconfirmed. Each arm below therefore gets its own case, and the
 * aggregate case is the one that pins the counts.
 *
 * The probe case is here for the same reason: `prepareReformatHost` is the
 * non-destructive production probe, while `prepareTrackedEditing` is the only
 * entry point that arms the mutation adapter's capability set, immediately
 * before Apply.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyReviewedPlan, prepareReformatHost, reformatDocument } from "../../src/reformat";
import {
  createGovernanceProfile,
  ScopePolicySchema,
} from "../../src/core/domain/GovernanceProfile";
import { toAnalysisCapabilities } from "../../src/word/capabilityProbe";
import * as formattingReader from "../../src/word/formattingReader";
import * as capabilityProbe from "../../src/word/capabilityProbe";
import * as planner from "../../src/changes/planner";
import * as revisionAdapter from "../../src/word/revisionAdapter";
import { STAGE_01_PASSED, setStage01Passed } from "../../src/word/revisionAdapter";
import type { WordCapabilities } from "../../src/word/capabilityProbe";
import { v4 as uuidv4 } from "uuid";
import { StyleProfileSchema } from "../../src/core/domain/StyleProfile";
import { SAMPLE_PROFILE } from "../fixtures/sampleDocs";
import type { ChangePlan } from "../../src/core/domain/ChangePlan";
import { ChangePlanSchema } from "../../src/core/domain/ChangePlan";
import { hashDocument } from "../../src/word/documentReader";
import * as documentReader from "../../src/word/documentReader";
import type { FormattingSnapshot } from "../../src/formatting/formattingSnapshot";

/*
 * E9 removed `capitalisation.sentenceCase`, which is what used to make the
 * lower-case body text `"hello world"` produce a correctable finding — a
 * sentence opening without a capital. The pipeline tests below need a document
 * the deterministic review will act on, so the profile supplies a case-sensitive
 * substitution instead: `hello` → `greetings`.
 *
 * It is case-sensitive on purpose. `"Hello world"` (the "skips the apply step
 * when there are no findings" case) must still produce nothing, and the only
 * difference between the two bodies is the case of the first word.
 */
const PROFILE = StyleProfileSchema.parse({
  ...SAMPLE_PROFILE,
  language: {
    terminology: [
      { id: "sample-greeting", source: "hello", caseSensitive: true, replacement: "greetings" },
    ],
  },
});

const FULL_CAPABILITIES: WordCapabilities = {
  supportsInsertText: true,
  supportsReplaceText: true,
  supportsInsertParagraph: true,
  supportsInsertBreak: true,
  supportsStyles: true,
  supportsParagraphFormat: true,
  supportsCharacterFormat: true,
  supportsResetCharacterFormatting: true,
  supportsListLevel: true,
  supportsRevisions: true,
  supportsSelection: true,
  supportsRangedReplacement: true,
  supportsParagraphResolution: true,
  supportsHighlight: true,
  supportsContextMenuApi: true,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  supportsRibbonUpdate: true,
  supportsTrackedChangeInspection: true,
  hostName: "Word",
  hostVersion: "16.0",
};

function makeRangeMock(
  onInsert?: (text: string, start: number, end: number) => void,
  textProvider?: () => string,
) {
  let lastStart = 0;
  let lastEnd = 0;
  return {
    get text() {
      if (textProvider) {
        return textProvider().slice(lastStart, lastEnd);
      }
      return "";
    },
    insertText: vi.fn(function (this: unknown, text: string) {
      onInsert?.(text, lastStart, lastEnd);
      return this;
    }),
    insertBreak: vi.fn(),
    insertParagraph: vi.fn(() => ({ format: {}, load: vi.fn() })),
    paragraphs: { load: vi.fn(), items: [] },
    font: { name: "", size: 0, color: "", load: vi.fn(), set: vi.fn(), reset: vi.fn() },
    paragraphFormat: { set: vi.fn() },
    listFormat: { set: vi.fn() },
    style: "",
    set: vi.fn(function (this: unknown, opts: { start: number; end: number }) {
      lastStart = opts.start;
      lastEnd = opts.end;
      return this;
    }),
    load: vi.fn(),
  };
}

function makeFormattingSnapshot(text: string): FormattingSnapshot {
  return {
    id: "snapshot-1",
    text,
    paragraphs: [],
    capturedAt: "2026-01-01T00:00:00.000Z",
    hash: "abc123",
  };
}

function installOffice(
  bodyText: string,
  trackingMode: unknown = "Off",
  textProvider?: () => string,
) {
  let currentText = bodyText;
  let lastReadText: string | undefined;
  const readBodyText = (): string => {
    const value = textProvider ? textProvider() : currentText;
    lastReadText = value;
    return value;
  };
  const rangeMock = makeRangeMock(
    (text, start, end) => {
      currentText = `${currentText.slice(0, start)}${text}${currentText.slice(end)}`;
    },
    () => currentText,
  );
  const sharedDoc: Record<string, unknown> = {
    id: "doc-1",
    load: vi.fn(),
    changeTrackingMode: trackingMode,
  };
  const body: Record<string, unknown> = {
    load: vi.fn(),
    getRange: vi.fn(() => rangeMock),
    getReviewedText: vi.fn(() => ({
      load: vi.fn(),
      get value() {
        return lastReadText ?? (textProvider ? textProvider() : currentText);
      },
    })),
    getTrackedChanges: vi.fn(() => ({
      load: vi.fn(),
      items: [
        {
          load: vi.fn(),
          type: "Added",
          author: "Test Author",
          date: null,
          text: "inserted text",
          getRange: vi.fn(() => ({ load: vi.fn(), start: 100, end: 105 })),
        },
      ],
    })),
    paragraphs: {
      load: vi.fn(),
      items: [
        {
          load: vi.fn(),
          get text() {
            return currentText;
          },
          style: { name: "Normal" },
          format: { alignment: null, lineSpacing: null, spaceAfter: null, spaceBefore: null },
          font: { name: null, size: null, color: null, bold: null, italic: null, underline: null },
        },
      ],
    },
  };
  Object.defineProperty(body, "text", {
    get: () => readBodyText(),
    configurable: true,
  });
  sharedDoc["body"] = body;
  sharedDoc["getSelection"] = vi.fn(() => ({ getRange: vi.fn(() => rangeMock) }));
  sharedDoc["styles"] = { load: vi.fn(), items: [] };

  const context = {
    document: sharedDoc,
    host: { name: "Word", version: "16.0" },
    sync: vi.fn(),
  };
  const wordRun = vi.fn(<T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context));
  const officeRun = vi.fn(<T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context));
  const hostGlobals = globalThis as { Office?: unknown; Word?: unknown };
  hostGlobals.Office = {
    run: officeRun,
    roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
    BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
    InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
  };
  hostGlobals.Word = { run: wordRun };

  return { rangeMock, sharedDoc, wordRun, officeRun };
}

describe("reformatDocument integration", () => {
  let originalOffice: unknown;
  let originalWord: unknown;

  beforeEach(() => {
    const hostGlobals = globalThis as { Office?: unknown; Word?: unknown };
    originalOffice = hostGlobals.Office;
    originalWord = hostGlobals.Word;
    window.localStorage.setItem("ToneForge.TrackedEditingEnabled", "true");
    setStage01Passed(false);
    vi.spyOn(capabilityProbe, "probeWordCapabilities").mockResolvedValue(FULL_CAPABILITIES);
  });

  afterEach(() => {
    const hostGlobals = globalThis as { Office?: unknown; Word?: unknown };
    hostGlobals.Office = originalOffice;
    hostGlobals.Word = originalWord;
    setStage01Passed(false);
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    vi.restoreAllMocks();
  });

  it("runs the full pipeline with deterministic findings and tracked apply", async () => {
    const { wordRun, officeRun } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
    });

    expect(result.report.profileId).toBe(PROFILE.id);
    // The deterministic report names the document by its identity rather than
    // by a bare hash, so the plan and the report are compared through the field
    // each one actually has.
    expect(result.report.documentIdentity.contentHash).toMatch(/^[0-9a-f]{8}$/);
    expect(result.plan.docHash).toBe(result.report.documentIdentity.contentHash);
    expect(result.plan.baseDocId).toBe("doc-1");
    expect(result.plan.stale).toBe(false);
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((item) => item.applied)).toBe(true);
    expect(result.tracking.managed).toBe(true);
    expect(result.tracking.modeBefore).toBe("Off");
    expect(result.tracking.modeAfter).toBe("Off");
    expect(result.tracking.recordedCount).toBeGreaterThan(0);
    expect(result.applied).toBe(true);
    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(wordRun.mock.calls.length).toBeGreaterThan(0);
    expect(officeRun).not.toHaveBeenCalled();
  });

  it("skips the apply step when there are no findings", async () => {
    installOffice("Hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const formattingSpy = vi.spyOn(formattingReader, "getFormattingSnapshot");
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
      formattingSnapshot: makeFormattingSnapshot("Hello world"),
    });

    expect(result.plan.changes).toHaveLength(0);
    expect(result.results).toEqual([]);
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(formattingSpy).not.toHaveBeenCalled();
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("short-circuits empty documents without formatting or mutation reads", async () => {
    const { wordRun } = installOffice("");
    setStage01Passed(true, FULL_CAPABILITIES);
    const formattingSpy = vi.spyOn(formattingReader, "getFormattingSnapshot");
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
    });

    expect(result.report.summary.total).toBe(0);
    expect(result.plan.changes).toHaveLength(0);
    expect(result.results).toEqual([]);
    expect(result.applied).toBe(false);
    expect(formattingSpy).not.toHaveBeenCalled();
    expect(applySpy).not.toHaveBeenCalled();
    expect(wordRun.mock.calls.length).toBe(1);
  });

  it("returns a preview plan without entering the mutation adapter", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
      preview: true,
      currentDocHash: "preview-stale-hash",
    });

    expect(result.plan.changes.length).toBeGreaterThan(0);
    expect(result.plan.stale).toBe(true);
    expect(result.results).toEqual([]);
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("marks a caller-observed hash mismatch stale before apply", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
      currentDocHash: "stale-hash",
    });

    expect(result.plan.stale).toBe(true);
    expect(result.results).toEqual([]);
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("refuses immediately when tracked editing is disabled", async () => {
    installOffice("hello world");
    window.localStorage.setItem("ToneForge.TrackedEditingEnabled", "false");
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
    });

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.results[0]?.error).toContain("Tracked editing is disabled");
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("refuses to plan or apply when deterministic coverage has a mandatory-scope blocker", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");
    const basePolicy = createGovernanceProfile(PROFILE);
    const policy = {
      ...basePolicy,
      scope: ScopePolicySchema.parse({
        ...basePolicy.scope,
        mandatoryScopes: ["body", "headings", "tables"],
      }),
    };

    const result = await reformatDocument({ profile: PROFILE, policy });

    expect(result.report.coverage.complete).toBe(false);
    expect(result.report.coverage.blockers.some((blocker) => blocker.scope === "tables")).toBe(
      true,
    );
    expect(result.sharedCoverage.complete).toBe(false);
    expect(result.plan.changes).toHaveLength(0);
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("refuses to plan or apply when the analysis window is truncated", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({ profile: PROFILE, maxChars: 5 });

    expect(result.report.coverage.complete).toBe(false);
    expect(result.report.coverage.blockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: "body",
          reason: "Analysis window is shorter than the complete document",
        }),
      ]),
    );
    expect(result.sharedCoverage.complete).toBe(false);
    expect(result.sharedCoverage.unprocessed).toContain(
      "Analysis window is shorter than the complete document",
    );
    expect(result.plan.changes).toHaveLength(0);
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  /*
   * Spec §3.2 removed semantic analysis from this path, and with it the three
   * tests that asserted it: the abort propagation, the "runs semantic when
   * includeRawText is true" case, and the "skips semantic when false" case.
   *
   * They are deleted rather than repointed at the new engine. Each asserted
   * behaviour that no longer exists — including the `signal` and `registry`
   * parameters, which the new options type does not have — and a test rewritten
   * to assert something else under the same name would be a test whose name
   * promised one thing and whose body checked another.
   *
   * What replaces the zero-LLM guarantee is not an absence of coverage: the
   * ESLint scope over `src/analysis/deterministic/**` makes an `ai` import a
   * build failure, and `tests/unit/analysis/deterministic/` asserts the report
   * type cannot carry a semantic finding. The second of those is stronger than
   * a spy on `registry.complete` ever was — a spy proves a given mock was not
   * called; a type cannot prove it was called.
   */

  it("uses a provided formatting snapshot without reading a second snapshot", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const formattingSpy = vi.spyOn(formattingReader, "getFormattingSnapshot");

    const result = await reformatDocument({
      profile: PROFILE,
      formattingSnapshot: makeFormattingSnapshot("hello world"),
    });

    // No formatting findings, because the supplied snapshot has no paragraphs
    // to compare. The summary buckets are the three the Review UI groups by.
    expect(result.report.summary.byCategoryGroup.formatting).toBe(0);
    expect(result.applied).toBe(true);
    expect(formattingSpy).not.toHaveBeenCalled();
  });

  it("refuses to apply when the host exposes no managed tracking control", async () => {
    installOffice("hello world", null);
    setStage01Passed(true, FULL_CAPABILITIES);

    const result = await reformatDocument({
      profile: PROFILE,
    });

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.results[0]?.error).toContain("Managed Track Changes");
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
  });

  it("aborts before the adapter when the live document hash differs", async () => {
    let tick = 0;
    installOffice("hello world", "Off", () => (tick++ === 0 ? "hello world" : "hello world!"));
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({
      profile: PROFILE,
    });

    expect(result.plan.changes.length).toBeGreaterThan(0);
    expect(result.plan.stale).toBe(false);
    expect(result.results).toEqual([]);
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("refuses conflicting plans without explicit override", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");
    const conflictingPlan = createConflictingPlan();
    vi.spyOn(planner, "planChanges").mockReturnValue(conflictingPlan);

    const result = await reformatDocument({
      profile: PROFILE,
      allowConflictingApply: false,
    });

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.results[0]?.error).toContain("conflict");
    expect(result.tracking).toEqual({ managed: false });
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("refuses conflicting plans even when a legacy acknowledgement flag is supplied", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");
    const conflictingPlan = createConflictingPlan();
    vi.spyOn(planner, "planChanges").mockReturnValue(conflictingPlan);

    const result = await reformatDocument({
      profile: PROFILE,
      allowConflictingApply: true,
    });

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("verifies formatting readback for non-text plans", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "test style readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "h" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    const formattingSnapshot = makeFormattingSnapshot("hello world");
    formattingSnapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Heading 2",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(formattingSnapshot);

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(true);
  });

  it("reports formatting readback mismatch instead of claiming success", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "setListLevel",
          range: { start: 0, end: 1 },
          payload: { level: 2 },
          rationale: "test list readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "h" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    const formattingSnapshot = makeFormattingSnapshot("hello world");
    formattingSnapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Normal",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: 0,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(formattingSnapshot);

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.unverifiedCount).toBe(1);
    expect(result.outcome.failedCount).toBe(0);
    expect(result.verificationError).toContain("expected list level 2");
  });

  /*
   * Spec §19, at the orchestrator rather than the component.
   *
   * The previous readback returned on the *first* mismatch, so this plan would
   * have reported one error and said nothing about the change that landed. Under
   * Track Changes that is the case a user most needs itemised: two revisions are
   * in the document, one is right and one is not, and the decision is per
   * revision.
   */
  it("itemises every change when only one of two failed the readback", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const good = uuidv4();
    const bad = uuidv4();
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: good,
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "the style that did land",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
        {
          id: bad,
          type: "setListLevel",
          range: { start: 0, end: 1 },
          payload: { level: 2 },
          rationale: "the list level that did not",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "h" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [
        { changeId: good, applied: true },
        { changeId: bad, applied: true },
      ],
      tracking: { managed: true },
    });
    // The readback serves the style the plan asked for and a list level it did
    // not: one change confirms, one does not.
    const snapshot = makeFormattingSnapshot("hello world");
    snapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Heading 2",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: 0,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(snapshot);

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes).toHaveLength(2);
    expect(result.outcome.verifiedCount).toBe(1);
    expect(result.outcome.unverifiedCount).toBe(1);
    expect(result.outcome.changes.find((entry) => entry.changeId === good)?.verified).toBe(true);
    expect(result.outcome.changes.find((entry) => entry.changeId === bad)?.verified).toBe(false);
    expect(result.outcome.changes.find((entry) => entry.changeId === bad)?.error).toMatch(
      /list level/,
    );
  });

  it("counts the changes the adapter refused separately from the ones it wrote", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const refused = uuidv4();
    const written = uuidv4();
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: refused,
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Normal" },
          rationale: "refused",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
        {
          id: written,
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "written",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [
        { changeId: refused, applied: false, error: "Target is in a protected range." },
        { changeId: written, applied: true },
      ],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(false);
    expect(result.outcome.failedCount).toBe(1);
    expect(result.outcome.changes).toHaveLength(2);
    expect(result.outcome.changes.find((entry) => entry.changeId === refused)?.error).toMatch(
      /protected range/,
    );
  });

  it("refreshes the review after a verified apply, so remaining issues are reported", async () => {
    /*
     * §19's "remaining deviations". A correction can leave a finding standing, and
     * a report that only counted the verification would say "all good" about a
     * document that still does not match the profile. The refresh is a *fresh*
     * review rather than a subtraction for exactly that reason.
     */
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "test",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    const snapshot = makeFormattingSnapshot("hello world");
    snapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Heading 2",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(snapshot);

    const result = await applyReviewedPlan({
      plan,
      profile: PROFILE,
      capabilities: toAnalysisCapabilities(FULL_CAPABILITIES),
    });

    expect(result.outcome.remainingFindings).not.toBeNull();
    expect(result.outcome.remainingFindings?.reviewType).toBe("deterministic");
  });

  /*
   * The `resetCharacterFormatting` and `setCharacterFormat` arms.
   *
   * `resetCharacterFormatting` is the one whose success condition is a list of
   * absences — every font property null and none of bold, italic or underline
   * true. Asserting only the failure direction would leave a reset that
   * half-worked reporting as verified, so the success case here serves a
   * genuinely cleared paragraph and the failure case one that still carries the
   * author's bold.
   */
  it("confirms a cleared character format and reports one that is still bold", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const cleared = uuidv4();
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: cleared,
          type: "resetCharacterFormatting",
          range: { start: 0, end: 1 },
          payload: {},
          rationale: "test reset readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: cleared, applied: true }],
      tracking: { managed: true },
    });

    // A cleared paragraph: every font property null, no emphasis, and the
    // provenance states the character properties were actually read.
    const clearedSnapshot = makeFormattingSnapshot("hello world");
    clearedSnapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Normal",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
        provenance: {
          fontName: "style",
          fontSize: "style",
          fontColor: "style",
          bold: "style",
          italic: "style",
          underline: "style",
        },
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(clearedSnapshot);

    const confirmed = await applyReviewedPlan({ plan });
    expect(confirmed.outcome.verifiedCount).toBe(1);

    // Null font fields without read provenance are "not read", not "cleared".
    const unreadSnapshot = makeFormattingSnapshot("hello world");
    unreadSnapshot.paragraphs = [
      {
        ...(clearedSnapshot.paragraphs[0] as (typeof clearedSnapshot.paragraphs)[number]),
        provenance: {
          fontName: "unknown",
          fontSize: "unknown",
          fontColor: "unknown",
          bold: "unknown",
          italic: "unknown",
          underline: "unknown",
        },
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(unreadSnapshot);
    const unverified = await applyReviewedPlan({ plan });
    expect(unverified.outcome.verifiedCount).toBe(0);
    expect(unverified.outcome.changes[0]?.error).toMatch(/could not confirm/i);
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(clearedSnapshot);

    // The same plan against a paragraph that still carries bold: the reset did not
    // take, and saying so is the whole point of the readback.
    const stillBold = makeFormattingSnapshot("hello world");
    stillBold.paragraphs = [
      {
        ...(clearedSnapshot.paragraphs[0] as (typeof clearedSnapshot.paragraphs)[number]),
        bold: true,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(stillBold);

    const refused = await applyReviewedPlan({ plan });
    expect(refused.outcome.verifiedCount).toBe(0);
    expect(refused.outcome.changes[0]?.error).toMatch(/direct character formatting/);
  });

  it("confirms a character-format write against the properties it set", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "setCharacterFormat",
          range: { start: 0, end: 1 },
          payload: { name: "Georgia", size: 12 },
          rationale: "test character readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    const snapshot = makeFormattingSnapshot("hello world");
    snapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Normal",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: "Georgia",
        fontSize: 12,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(snapshot);

    const result = await applyReviewedPlan({ plan });
    expect(result.outcome.verifiedCount).toBe(1);
  });

  it("confirms paragraph formatting against every property the plan set", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "setParagraphFormat",
          range: { start: 0, end: 1 },
          payload: { alignment: "justified", spaceAfter: 6 },
          rationale: "test paragraph readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    const snapshot = makeFormattingSnapshot("hello world");
    snapshot.paragraphs = [
      {
        index: 0,
        text: "hello world",
        styleName: "Normal",
        alignment: "justified",
        lineSpacing: null,
        spaceAfter: 6,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(snapshot);

    const result = await applyReviewedPlan({ plan });
    expect(result.outcome.verifiedCount).toBe(1);
  });

  it("reports a readback that did not contain the target paragraph at all", async () => {
    /*
     * A distinct failure from "the value did not match": the paragraph is gone,
     * which happens when the apply shifted the document and the readback indexes
     * no longer line up. Reporting "readback did not match" there would send the
     * user to look at a formatting difference on a paragraph that no longer
     * exists at that position.
     */
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "test missing-target readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
      tracking: { managed: true },
    });
    // No paragraphs at all: the readback found nothing to compare against.
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(
      makeFormattingSnapshot(""),
    );

    const result = await applyReviewedPlan({ plan });
    expect(result.outcome.changes[0]?.error).toMatch(/did not contain the target paragraph/);
  });

  it("probes the host without arming the mutation adapter", async () => {
    /*
     * `prepareReformatHost` is the only production entry point that establishes
     * the capability set the adapter later enforces, and it is deliberately
     * non-destructive: it returns a probe result and nothing else. Asserting both
     * halves matters — the result is useful, and the stage flag stays false
     * because no host has been certified (ADR-0058).
     */
    setStage01Passed(false, FULL_CAPABILITIES);
    installOffice("hello world");
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const probed = await prepareReformatHost();

    expect(probed.hostName).toBe("Word");
    // Every new family defaults to `false` until a real host proves otherwise.
    expect(probed.supportsTables).toBe(false);
    expect(probed.supportsHeadersFooters).toBe(false);
    expect(probed.supportsSections).toBe(false);
    /*
     * The probe read the object model and wrote nothing. A probe that reached the
     * adapter would make ADR-0058's "the flag stays false until a real host has
     * been certified" claim false on the first Debug run, so this is asserted
     * through the adapter rather than through the probe result: the mock host
     * has no tracking surface, and arming the adapter against it would throw.
     */
    expect(probed.supportsRevisions).toBeTypeOf("boolean");
    expect(probed.supportsInsertBreak).toBeTypeOf("boolean");
    // Asserted through the adapter, not through the probe result: a probe that
    // reached the adapter would make ADR-0058's "the flag stays false until a real
    // host has been certified" claim false on the first Debug run.
    expect(applySpy).not.toHaveBeenCalled();
  });

  it("reports a preview as attempting nothing, rather than as four failures", async () => {
    installOffice("hello world");
    const result = await reformatDocument({
      profile: PROFILE,
      capabilities: toAnalysisCapabilities(FULL_CAPABILITIES),
      preview: true,
    });

    // The distinction that `noAttemptOutcome` exists for: a preview is not a
    // refused apply, and rendering it as one would blame the adapter for a
    // decision this function made before reaching it.
    expect(result.outcome.failedCount).toBe(0);
    expect(result.outcome.verifiedCount).toBe(0);
    result.outcome.changes.forEach((entry) => {
      expect(entry.verified).toBe(false);
    });
  });

  it("uses the complete-document hash for text readback with a bounded analysis window", async () => {
    const { rangeMock } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "HELLO" },
          rationale: "test complete-document readback",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 0, end: 5 });
      rangeMock.insertText("HELLO");
      return {
        results: [{ changeId: plan.changes[0]?.id ?? "", applied: true }],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, maxChars: 5 });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(true);
  });

  it("applies a previously reviewed plan with a fresh structured protection check", async () => {
    const { sharedDoc } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const preview = await reformatDocument({
      profile: PROFILE,
      preview: true,
    });
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");
    const governanceRevision = preview.plan.governancePolicyRevision;
    if (governanceRevision === undefined) throw new Error("preview must capture policy revision");

    const result = await applyReviewedPlan({
      plan: preview.plan,
      currentGovernancePolicyRevision: governanceRevision,
    });

    expect(applySpy).toHaveBeenCalledWith(
      preview.plan,
      preview.plan.docHash,
      false,
      expect.any(Array),
      governanceRevision,
      undefined,
    );
    expect(result.applied).toBe(true);
    expect(result.stale).toBe(false);
    expect(sharedDoc["body"]).toBeDefined();
  });

  it("refuses a reviewed plan when the document hash changed", async () => {
    let tick = 0;
    installOffice("hello world", "Off", () => (tick++ === 0 ? "hello world" : "changed"));
    setStage01Passed(true, FULL_CAPABILITIES);
    const preview = await reformatDocument({
      profile: PROFILE,
      preview: true,
    });
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await applyReviewedPlan({ plan: preview.plan });

    expect(result.stale).toBe(true);
    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("forwards the governance policy through reviewed apply so protection overrides work", async () => {
    const quotedText = 'He said "leave it alone".';
    installOffice(quotedText);
    const basePolicy = createGovernanceProfile(PROFILE);
    const policy = {
      ...basePolicy,
      protection: { ...basePolicy.protection, protectQuotedText: false },
    };
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument(quotedText),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 2 },
          payload: { text: "They" },
          rationale: "test policy override",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "He" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });

    const result = await applyReviewedPlan({
      plan,
      governanceProfile: policy,
      skipRemainingFindingsRefresh: true,
    });

    expect(result.results[0]?.applied).toBe(true);
    expect(result.applied).toBe(true);
  });

  it("preserves adapter protection refusal reasons in reformatDocument", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async (plan) => ({
      results: plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: "Change targets protected range: quoted-text",
      })),
      tracking: { managed: false },
    }));

    const result = await reformatDocument({ profile: PROFILE });

    expect(result.results[0]?.error).toContain("targets protected range");
    expect(result.verificationError).toContain("targets protected range");
    expect(result.verificationError).not.toContain("Managed Track Changes");
    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.outcome.failedCount).toBe(result.plan.changes.length);
  });

  it("reports a partial adapter failure without claiming verification", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "HELLO" },
          rationale: "test partial apply",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 6, end: 11 },
          payload: { text: "WORLD" },
          rationale: "test partial apply",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(planner, "planChanges").mockReturnValue(plan);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(
      async (received) => ({
        results: received.changes.map((change, index) =>
          index === 0
            ? { changeId: change.id, applied: true }
            : { changeId: change.id, applied: false, error: "host rejected the second write" },
        ),
        tracking: { managed: true },
      }),
    );

    const result = await reformatDocument({ profile: PROFILE });

    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.outcome.failedCount).toBe(1);
    expect(result.outcome.unverifiedCount).toBe(1);
    expect(result.outcome.changes[1]?.error).toContain("host rejected the second write");
  });

  it("verifies mixed text and formatting plans against the formatting readback", async () => {
    const { rangeMock } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "greetings" },
          rationale: "mixed text change",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
        {
          id: uuidv4(),
          type: "applyStyle",
          range: { start: 0, end: 1 },
          payload: { styleName: "Heading 2" },
          rationale: "mixed style change",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: {
            kind: "node",
            nodeId: "word-paragraph-style-0",
            expectedText: "hello world",
          },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(planner, "planChanges").mockReturnValue(plan);
    const snapshot = makeFormattingSnapshot("hello world");
    snapshot.paragraphs = [
      {
        index: 0,
        nodeId: "word-paragraph-style-0",
        text: "hello world",
        styleName: "Normal",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(snapshot);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(
      async (received) => {
        rangeMock.set({ start: 0, end: 5 });
        rangeMock.insertText("greetings");
        return {
          results: received.changes.map((change) => ({ changeId: change.id, applied: true })),
          tracking: { managed: true },
        };
      },
    );

    const result = await reformatDocument({ profile: PROFILE });

    expect(result.verified).toBe(false);
    const styleEntry = result.outcome.changes.find((entry) => {
      const change = plan.changes.find((item) => item.id === entry.changeId);
      return change?.type === "applyStyle";
    });
    const textEntry = result.outcome.changes.find((entry) => {
      const change = plan.changes.find((item) => item.id === entry.changeId);
      return change?.type === "replaceText";
    });
    expect(textEntry?.verified).toBe(true);
    expect(styleEntry?.verified).toBe(false);
    expect(styleEntry?.error).toMatch(/Heading 2/);
  });

  it("disarms the adapter after a reviewed-plan conflict refusal", async () => {
    installOffice("hello world");
    setStage01Passed(false);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "HELLO" },
          rationale: "test conflict refusal",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
      ],
      conflicts: ["conflict"],
      stale: false,
      findings: [],
    });
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("verifies each text change separately when only one of two landed", async () => {
    const { rangeMock } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const firstId = uuidv4();
    const secondId = uuidv4();
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: firstId,
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "greetings" },
          rationale: "first text change",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
        {
          id: secondId,
          type: "replaceText",
          range: { start: 6, end: 11 },
          payload: { text: "earth" },
          rationale: "second text change",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "world" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(
      async (received) => {
        // The host applies only the first change; the second is reported applied
        // but never reaches the document.
        rangeMock.set({ start: 0, end: 5 });
        rangeMock.insertText("greetings");
        return {
          results: received.changes.map((change) => ({ changeId: change.id, applied: true })),
          tracking: { managed: true },
        };
      },
    );

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes.find((entry) => entry.changeId === firstId)?.verified).toBe(true);
    expect(result.outcome.changes.find((entry) => entry.changeId === secondId)?.verified).toBe(
      false,
    );
    expect(result.outcome.verifiedCount).toBe(1);
    expect(result.outcome.unverifiedCount).toBe(1);
  });

  it("reports a change type with no readback rule as unverified rather than verified", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: changeId,
          type: "insertBreak",
          range: { start: 0, end: 0 },
          payload: { breakType: "line" },
          rationale: "unhandled readback type",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId, applied: true }],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.changes[0]?.error).toMatch(/No post-apply readback rule/);
  });

  it("disarms the adapter when the post-preparation snapshot read rejects", async () => {
    installOffice("hello world");
    setStage01Passed(false);
    const plan = ChangePlanSchema.parse({
      schemaVersion: 2,
      id: uuidv4(),
      docHash: hashDocument("hello world"),
      baseDocId: "doc-1",
      createdAt: new Date().toISOString(),
      changes: [
        {
          id: uuidv4(),
          type: "replaceText",
          range: { start: 0, end: 5 },
          payload: { text: "HELLO" },
          rationale: "test post-preparation rejection",
          reversible: true,
          source: "deterministic",
          risk: "none",
          approvalRequired: false,
          approvalState: "notRequired",
          precondition: { kind: "text", expectedText: "hello" },
        },
      ],
      conflicts: [],
      stale: false,
      findings: [],
    });
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");
    vi.spyOn(documentReader, "getStructuredSnapshot").mockRejectedValue(
      new Error("host went away"),
    );

    const result = await applyReviewedPlan({ plan });

    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.results[0]?.error).toContain("could not be re-read before Apply");
    expect(applySpy).not.toHaveBeenCalled();
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("disarms the adapter when the post-preparation snapshot read rejects in reformatDocument", async () => {
    installOffice("hello world");
    setStage01Passed(false);
    const original = documentReader.getStructuredSnapshot;
    vi.spyOn(documentReader, "getStructuredSnapshot").mockImplementation(async (opts) => {
      if (STAGE_01_PASSED) throw new Error("host went away");
      return original(opts);
    });
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking");

    const result = await reformatDocument({ profile: PROFILE });

    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.results[0]?.error).toContain("could not be re-read before Apply");
    expect(applySpy).not.toHaveBeenCalled();
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("returns a typed unverified result when the post-apply snapshot read rejects in reformatDocument", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const original = documentReader.getDocumentSnapshot;
    let reads = 0;
    vi.spyOn(documentReader, "getDocumentSnapshot").mockImplementation(async (opts) => {
      reads += 1;
      if (reads > 1) throw new Error("post-apply host went away");
      return original(opts);
    });

    const result = await reformatDocument({ profile: PROFILE });

    expect(result.applied).toBe(true);
    expect(result.results.every((item) => item.applied)).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.verificationError).toContain("could not be re-read after Apply");
    expect(result.verificationError).toContain("post-apply host went away");
    expect(result.outcome.changes).toHaveLength(result.plan.changes.length);
    expect(result.outcome.changes.every((entry) => !entry.verified)).toBe(true);
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.unverifiedCount).toBe(result.plan.changes.length);
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("reports a raw-coordinate no-op write as unverified when the payload already exists", async () => {
    installOffice("Hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("Hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 11, unit: "character", coordinateSpace: "raw" },
        payload: { text: "Hello" },
        rationale: "raw no-op",
        reversible: true,
        source: "ai",
        risk: "none",
        approvalRequired: false,
        approvalState: "approved",
        precondition: { kind: "text", expectedText: "Hello world" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId, applied: true }],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.unverifiedCount).toBe(1);
  });

  it("reports a paragraph-unit no-op write as unverified when the paragraph still holds its old text", async () => {
    installOffice("Hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("Hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: {
          start: 0,
          end: 1,
          unit: "paragraph",
          target: { kind: "paragraph", index: 0 },
        },
        payload: { text: "Hello" },
        rationale: "paragraph no-op",
        reversible: true,
        source: "ai",
        risk: "none",
        approvalRequired: false,
        approvalState: "approved",
        precondition: {
          kind: "node",
          nodeId: "word-paragraph-p-1",
          expectedText: "Hello world",
        },
      },
    ]);
    const paragraphSnapshot = makeFormattingSnapshot("Hello world");
    paragraphSnapshot.paragraphs = [
      {
        index: 0,
        nodeId: "word-paragraph-p-1",
        sourcePath: "body/paragraph/0",
        text: "Hello world",
        styleName: "Normal",
        alignment: null,
        lineSpacing: null,
        spaceAfter: null,
        spaceBefore: null,
        listLevel: null,
        fontName: null,
        fontSize: null,
        fontColor: null,
        bold: null,
        italic: null,
        underline: null,
      },
    ];
    vi.spyOn(formattingReader, "getFormattingSnapshot").mockResolvedValue(paragraphSnapshot);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId, applied: true }],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.unverifiedCount).toBe(1);
  });

  it("reports a wrong-location write as unverified even when the payload appears elsewhere", async () => {
    const { rangeMock } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "wrong-location write",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 11, end: 11 });
      rangeMock.insertText(" HELLO");
      return {
        results: [{ changeId, applied: true }],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.verifiedCount).toBe(0);
  });

  it("reports a wrong-content write as unverified", async () => {
    const { rangeMock } = installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "wrong-content write",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 0, end: 5 });
      rangeMock.insertText("HEXXo");
      return {
        results: [{ changeId, applied: true }],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
  });

  it("does not let a landed change's payload mask an unlanded change in a mixed plan", async () => {
    const { rangeMock } = installOffice("alpha beta");
    setStage01Passed(true, FULL_CAPABILITIES);
    const landedId = uuidv4();
    const unlandedId = uuidv4();
    const plan = readbackPlan("alpha beta", [
      {
        id: landedId,
        type: "replaceText",
        range: { start: 0, end: 5, unit: "character", coordinateSpace: "raw" },
        payload: { text: "omega" },
        rationale: "landed raw change",
        reversible: true,
        source: "ai",
        risk: "none",
        approvalRequired: false,
        approvalState: "approved",
        precondition: { kind: "text", expectedText: "alpha" },
      },
      {
        id: unlandedId,
        type: "replaceText",
        range: { start: 6, end: 10 },
        payload: { text: "omega" },
        rationale: "unlanded reviewed change",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "beta" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 0, end: 5 });
      rangeMock.insertText("omega");
      return {
        results: [
          { changeId: landedId, applied: true },
          { changeId: unlandedId, applied: true },
        ],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes.find((entry) => entry.changeId === landedId)?.verified).toBe(
      true,
    );
    expect(result.outcome.changes.find((entry) => entry.changeId === unlandedId)?.verified).toBe(
      false,
    );
    expect(result.outcome.verifiedCount).toBe(1);
    expect(result.outcome.unverifiedCount).toBe(1);
  });

  it("reports a deleteRange no-op as unverified", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "deleteRange",
        range: { start: 6, end: 11 },
        payload: {},
        rationale: "delete no-op",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "world" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId, applied: true }],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.unverifiedCount).toBe(1);
  });

  it("reports duplicate change identifiers as unverified rather than guessing attribution", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const duplicateId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: duplicateId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "duplicate id change one",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
      {
        id: duplicateId,
        type: "replaceText",
        range: { start: 6, end: 11 },
        payload: { text: "WORLD" },
        rationale: "duplicate id change two",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "world" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [
        { changeId: duplicateId, applied: true },
        { changeId: duplicateId, applied: true },
      ],
      tracking: { managed: true },
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes.every((entry) => !entry.verified)).toBe(true);
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.changes[0]?.error).toMatch(/Duplicate change identifiers/);
  });

  it("returns a typed unverified result when the post-apply snapshot read rejects", async () => {
    installOffice("hello world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "post-apply snapshot rejection",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
    ]);
    const applySpy = vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockResolvedValue({
      results: [{ changeId, applied: true }],
      tracking: { managed: true },
    });
    vi.spyOn(documentReader, "getDocumentSnapshot").mockRejectedValue(
      new Error("post-apply host went away"),
    );

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(result.applied).toBe(true);
    expect(result.results[0]?.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.verificationError).toContain("could not be re-read after Apply");
    expect(result.verificationError).toContain("post-apply host went away");
    expect(result.outcome.changes).toHaveLength(1);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.changes[0]?.error).toContain("could not be re-read after Apply");
    expect(result.outcome.verifiedCount).toBe(0);
    expect(result.outcome.unverifiedCount).toBe(1);
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("does not simulate text readback when the plan contains a text-altering insertBreak", async () => {
    const { rangeMock } = installOffice("HELLO world");
    setStage01Passed(true, FULL_CAPABILITIES);
    const replaceId = uuidv4();
    const breakId = uuidv4();
    const plan = readbackPlan("HELLO world", [
      {
        id: replaceId,
        type: "replaceText",
        range: { start: 0, end: 11 },
        payload: { text: "HELLO" },
        rationale: "replace beside break",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "HELLO world" },
      },
      {
        id: breakId,
        type: "insertBreak",
        range: { start: 0, end: 0 },
        payload: { breakType: "line" },
        rationale: "newline insertion",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 0, end: 0 });
      rangeMock.insertText("X");
      return {
        results: [
          { changeId: replaceId, applied: true },
          { changeId: breakId, applied: true },
        ],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes.find((entry) => entry.changeId === replaceId)?.verified).toBe(
      false,
    );
    expect(result.outcome.changes.find((entry) => entry.changeId === breakId)?.verified).toBe(
      false,
    );
    expect(result.outcome.verifiedCount).toBe(0);
  });

  it("does not trust raw text readback when the host lacks getReviewedText", async () => {
    const { rangeMock, sharedDoc } = installOffice("hello world");
    const body = sharedDoc["body"] as Record<string, unknown>;
    delete body["getReviewedText"];
    setStage01Passed(true, FULL_CAPABILITIES);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "raw fallback host",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
    ]);
    vi.spyOn(revisionAdapter, "applyChangePlanWithTracking").mockImplementation(async () => {
      rangeMock.set({ start: 0, end: 5 });
      rangeMock.insertText("HELLO");
      return {
        results: [{ changeId, applied: true }],
        tracking: { managed: true },
      };
    });

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(result.applied).toBe(true);
    expect(result.verified).toBe(false);
    expect(result.outcome.changes[0]?.verified).toBe(false);
    expect(result.outcome.changes[0]?.error).toMatch(/getReviewedText/);
    expect(result.verificationError).toMatch(/getReviewedText/);
  });

  it("disarms and returns a typed refusal when the adapter rejects during reformatDocument apply", async () => {
    installOffice("hello world");
    setStage01Passed(false);
    const applySpy = vi
      .spyOn(revisionAdapter, "applyChangePlanWithTracking")
      .mockRejectedValue(new Error("adapter exploded"));

    const result = await reformatDocument({ profile: PROFILE });

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(STAGE_01_PASSED).toBe(false);
    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.results[0]?.error).toContain("Apply could not be completed");
    expect(result.results[0]?.error).toContain("adapter exploded");
    expect(result.outcome.failedCount).toBe(result.plan.changes.length);
    expect(result.outcome.verifiedCount).toBe(0);
  });

  it("disarms and returns a typed refusal when the adapter rejects during reviewed apply", async () => {
    installOffice("hello world");
    setStage01Passed(false);
    const changeId = uuidv4();
    const plan = readbackPlan("hello world", [
      {
        id: changeId,
        type: "replaceText",
        range: { start: 0, end: 5 },
        payload: { text: "HELLO" },
        rationale: "adapter rejection",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "hello" },
      },
    ]);
    const applySpy = vi
      .spyOn(revisionAdapter, "applyChangePlanWithTracking")
      .mockRejectedValue(new Error("adapter exploded"));

    const result = await applyReviewedPlan({ plan, skipRemainingFindingsRefresh: true });

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(STAGE_01_PASSED).toBe(false);
    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.results.every((item) => !item.applied)).toBe(true);
    expect(result.results[0]?.error).toContain("adapter exploded");
    expect(result.outcome.failedCount).toBe(1);
    expect(result.outcome.verifiedCount).toBe(0);
  });
});

function readbackPlan(documentText: string, changes: unknown[]): ChangePlan {
  return ChangePlanSchema.parse({
    schemaVersion: 2,
    id: uuidv4(),
    docHash: hashDocument(documentText),
    baseDocId: "doc-1",
    createdAt: new Date().toISOString(),
    changes,
    conflicts: [],
    stale: false,
    findings: [],
  });
}

function createConflictingPlan(): ChangePlan {
  const docHash = hashDocument("hello world");
  return ChangePlanSchema.parse({
    schemaVersion: 2,
    id: uuidv4(),
    docHash,
    baseDocId: "doc-1",
    createdAt: new Date().toISOString(),
    changes: [
      {
        id: uuidv4(),
        type: "insertText",
        range: { start: 0, end: 0 },
        payload: { text: "a" },
        rationale: "test",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "" },
      },
      {
        id: uuidv4(),
        type: "replaceText",
        range: { start: 0, end: 0 },
        payload: { text: "b" },
        rationale: "test",
        reversible: true,
        source: "deterministic",
        risk: "none",
        approvalRequired: false,
        approvalState: "notRequired",
        precondition: { kind: "text", expectedText: "" },
      },
    ],
    conflicts: [
      "Changes aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa and bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb conflict: same range has insertText and replaceText changes.",
    ],
    stale: false,
    findings: [],
  });
}
