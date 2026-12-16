/**
 * The degraded acquisition scope must stay degraded all the way to the DTO.
 *
 * These are regression tests for a failure that only appears against a real
 * Word host. When the first `context.sync()` was refused, `acquireAnalysisContext`
 * retried with a text-only plan and logged that it had recovered — but the DTO
 * builders that ran next still read `listItem.level`, which the retry had never
 * loaded. A real Office proxy answers an unloaded read by throwing
 * `PropertyNotLoaded`, so the retry threw on the way out and the scan still
 * failed. The unit mock returns `undefined` for an unloaded read, which is why
 * the suite was green while the add-in was not.
 *
 * The paragraph double below therefore *throws* on any property that was not
 * passed to `load()`, exactly as the host does.
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetRefusedCapabilities,
  acquireAnalysisContext,
  planAcquisitionLoads,
  LOADABLE_PARAGRAPH_PROPERTIES,
} from "../../../src/word/analysisAcquisition";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import { StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import { SAMPLE_PROFILE } from "../../fixtures/sampleDocs";

const ALL_ON: AnalysisCapabilities = {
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
  hostName: "Word",
  hostVersion: "16",
};

/** Parsed so the fixture satisfies the schema type the acquisition expects. */
const PROFILE = StyleProfileSchema.parse(SAMPLE_PROFILE);

/** Every property a host double was asked to read, across every transaction. */
const READS: string[] = [];

/** A property value the host would serve, and the name it is served under. */
const SERVED_VALUES: Record<string, unknown> = {
  text: "A list item",
  uniqueLocalId: "p-1",
  isListItem: true,
  listItem: { level: 2 },
  style: "List Paragraph",
  styleBuiltIn: "ListParagraph",
  alignment: "left",
  lineSpacing: 12,
  spaceAfter: 8,
  spaceBefore: 0,
  leftIndent: 36,
  rightIndent: 0,
  firstLineIndent: -18,
  font: {
    name: "Calibri",
    size: 11,
    color: "#000000",
    bold: false,
    italic: false,
    underline: false,
  },
  startOffset: 0,
  endOffset: 12,
};

/**
 * Build a paragraph that throws `PropertyNotLoaded` on any property the request
 * did not load — the behaviour that made this bug invisible to the test suite.
 *
 * A `Proxy` is used rather than a plain object because the whole point is that
 * the throw happens on *property access*, which is where Office does it.
 *
 * `requested` is shared with the request context so `context.sync()` can see
 * what this transaction asked for — a real host rejects the whole `sync`, not
 * the individual `load()` call.
 */
function createHostFont(served: Set<string>): Record<string, unknown> {
  const font: Record<string, unknown> = {};
  (["name", "size", "color", "bold", "italic", "underline"] as const).forEach((key) => {
    Object.defineProperty(font, key, {
      get() {
        const path = `font/${key}`;
        READS.push(path);
        if (!served.has(path)) throw propertyNotLoaded(path);
        return (SERVED_VALUES["font"] as Record<string, unknown>)[key];
      },
    });
  });
  return font;
}

function createHostParagraph(requested: Set<string>, isList: boolean): Record<string, unknown> {
  const served = new Set<string>();
  const rangeServed = new Set<string>();
  const font = createHostFont(served);
  return new Proxy(
    {
      load: (properties: string | string[]) => {
        (Array.isArray(properties) ? properties : [properties]).forEach((property) => {
          served.add(property);
          requested.add(property);
          // Loading a nested path makes its parent object readable too.
          const parent = property.split("/")[0];
          if (parent !== undefined) served.add(parent);
        });
      },
      getRange: () => ({
        load: (properties: string | string[]) => {
          (Array.isArray(properties) ? properties : [properties]).forEach((property) => {
            rangeServed.add(property);
          });
        },
        get start() {
          if (!rangeServed.has("start")) throw propertyNotLoaded("start");
          return 0;
        },
        get end() {
          if (!rangeServed.has("end")) throw propertyNotLoaded("end");
          return 10;
        },
      }),
    },
    {
      get(target, property: string | symbol) {
        if (property in target || typeof property === "symbol") {
          return Reflect.get(target, property);
        }
        READS.push(property);
        /*
         * `listItem` exists only for a paragraph that is in a list; asking a
         * non-list paragraph for it is the `ItemNotFound` that refused the whole
         * rich request before `PER_PARAGRAPH_PROPERTIES`. A double that served it
         * for every paragraph could not catch that.
         */
        if (property === "isListItem") return isList;
        if (property === "listItem" && !isList) throw propertyNotLoaded(property);
        if (!served.has(property)) throw propertyNotLoaded(property);
        if (property === "font") return font;
        return SERVED_VALUES[property];
      },
      has: () => true,
    },
  );
}

/** A property that is text-only, and so always safe to request. */
function isBaseProperty(property: string): boolean {
  return property === "text" || property === "uniqueLocalId";
}

function propertyNotLoaded(property: string): Error {
  return hostError(
    `The property '${property}' is not available. Before reading the property's value, call the load method on the containing object and call "context.sync()" on the associated request context.`,
    "PropertyNotLoaded",
  );
}

function hostError(message: string, code: string): Error {
  const error = new Error(message);
  error.name = "RichApi.Error";
  Object.assign(error, { code });
  return error;
}

/**
 * The property names a `Word.Paragraph` actually has.
 *
 * **Written out independently of the module under test, and that is the whole
 * point.** `analysisAcquisition.ts` declares its own list to make a bad name a
 * compile error, but a list cannot tell you a name is *wrong* — only that it is
 * not on that list. Someone who adds `"indent"` to the module's list satisfies
 * both its compiler and its own tests, and the scan degrades on a real host
 * exactly as before.
 *
 * So this copy is the second, independent statement of what a paragraph has,
 * and the test below compares the two. Adding a name to one and not the other
 * fails the suite, which is the moment a plausible-sounding entry gets checked
 * against the reference:
 * <https://learn.microsoft.com/javascript/api/word/word.paragraph>
 *
 * Note what is absent, because each of these cost a real scan its whole
 * paragraph-format family: `paragraphFormat` (reached through a style, not a
 * paragraph), `keepNext`, `keepLines`, `pageBreakBefore`.
 */
const HOST_PARAGRAPH_PROPERTIES: ReadonlySet<string> = new Set([
  "text",
  "uniqueLocalId",
  "style",
  "styleBuiltIn",
  "isListItem",
  "listItem",
  "alignment",
  "lineSpacing",
  "spaceAfter",
  "spaceBefore",
  "leftIndent",
  "rightIndent",
  "firstLineIndent",
  "font",
  "font/name",
  "font/size",
  "font/color",
  "font/bold",
  "font/italic",
  "font/underline",
]);

/** Number of `Office.run` transactions the current host has served. */
let TRANSACTIONS = 0;

/**
 * Install a Word host whose body serves paragraphs and, when asked to, refuses
 * the rich scope.
 *
 * `true` refuses the first rich transaction only, which models a host that
 * recovered. `"always"` models a host that genuinely does not serve the family,
 * which is what a re-probe has to keep coping with. `false` never refuses.
 */
function installHost(failRichScope: boolean | "always", hostIsList = true): void {
  const failures = {
    remaining: failRichScope === "always" ? Number.POSITIVE_INFINITY : failRichScope ? 1 : 0,
  };
  TRANSACTIONS = 0;
  /*
   * A fresh paragraph proxy per transaction, as Office does. Reusing one would
   * let the first (refused) request's `load()` calls satisfy the second, which
   * is precisely the confusion this test exists to rule out: the retry must
   * start from nothing but the properties its own plan asks for.
   */
  const requested = new Set<string>();
  const context = {
    document: {
      id: "doc-1",
      body: {
        text: "A list item",
        load: () => undefined,
        paragraphs: {
          load: () => undefined,
          get items(): unknown[] {
            return [createHostParagraph(requested, hostIsList)];
          },
        },
      },
      get styles() {
        const loaded = new Set<string>();
        const styleFont: Record<string, unknown> = {};
        (["name", "size", "color", "bold", "italic", "underline"] as const).forEach((key) => {
          Object.defineProperty(styleFont, key, {
            get() {
              const path = `font/${key}`;
              if (!loaded.has(path)) throw propertyNotLoaded(path);
              return (SERVED_VALUES["font"] as Record<string, unknown>)[key];
            },
          });
        });
        const allowedStyleProperties = new Set([
          "name",
          "nameLocal",
          "font/name",
          "font/size",
          "font/color",
          "font/bold",
          "font/italic",
          "font/underline",
        ]);
        return {
          load: () => undefined,
          items: [
            {
              load(properties: string | string[]) {
                (Array.isArray(properties) ? properties : [properties]).forEach((property) => {
                  if (!allowedStyleProperties.has(property)) {
                    throw hostError(
                      `The property '${property}' does not exist on Word.Style.`,
                      "GeneralException",
                    );
                  }
                  loaded.add(property);
                });
              },
              get name() {
                return "List Paragraph";
              },
              get nameLocal() {
                return "List Paragraph";
              },
              get font() {
                return styleFont;
              },
            },
          ],
        };
      },
    },
    host: { name: "Word", version: "16.0" },
    /*
     * The request context rejects the whole `sync` in two distinct ways.
     *
     * An unknown property name is the host's `GeneralException`: Word does not
     * decline one name and serve the rest, it refuses the transaction. This
     * check is what makes that a *detectable* condition in the suite rather than
     * a silent degradation — the same fallback the real host triggers, so a bad
     * name now costs the formatting family here too.
     *
     * It runs before, and independently of, `failures.remaining`: a name the
     * host does not have is always refused, on every transaction, and is not a
     * thing a host recovers from.
     */
    sync: async () => {
      const unknown = [...requested].filter((property) => !HOST_PARAGRAPH_PROPERTIES.has(property));
      const askedOptional = [...requested].some((property) => !isBaseProperty(property));
      const askedListItem = requested.has("listItem");
      requested.clear();
      /*
       * A non-list paragraph refuses `listItem` as `ItemNotFound` — the real
       * behaviour that cost every rich scan its scope. Checked before the
       * recoverable refusal, so a bulk request that wrongly carries `listItem`
       * fails here rather than reading as an ordinary host limitation.
       */
      if (!hostIsList && askedListItem) {
        throw hostError(
          "The property 'listItem' is not available because the paragraph is not in a list.",
          "ItemNotFound",
        );
      }
      if (unknown.length > 0) {
        throw hostError(
          `The property '${unknown[0]}' does not exist on Word.Paragraph.`,
          "GeneralException",
        );
      }
      if (askedOptional && failures.remaining > 0) {
        failures.remaining -= 1;
        throw hostError("The property is not available on this host.", "ItemNotFound");
      }
    },
  };

  (globalThis as { Office?: unknown }).Office = {
    run: <T>(func: (ctx: unknown) => Promise<T>): Promise<T> => {
      TRANSACTIONS += 1;
      return func(context);
    },
    roamingSettings: {
      get: () => undefined,
      set: () => undefined,
      saveAsync: (cb?: (result: unknown) => void) => cb?.(undefined),
    },
    InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
  };
}

describe("acquireAnalysisContext degraded scope", () => {
  beforeEach(() => {
    READS.length = 0;
    __resetRefusedCapabilities();
  });

  it("completes when the host refuses the rich scope, without reading an unloaded property", async () => {
    installHost(true);

    // The precondition: this host throws on any read of a property it did not
    // load. If the builders read one, this test throws exactly as Word did.
    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const formatting = context.formatting;
    const paragraph = formatting.paragraphs[0];
    expect(paragraph).toBeDefined();
    // Text survived the degradation, which is the entire point of the retry.
    expect(paragraph?.text).toBe("A list item");
    // `isListItem` is not a base property, so a degraded scope cannot claim to
    // know the node is a list item. Reporting it as a plain paragraph is the
    // honest answer; guessing "listItem" from the host's silence is not.
    expect(context.snapshot.nodes.some((node) => node.type === "listItem")).toBe(false);
    expect(context.snapshot.nodes.some((node) => node.type === "paragraph")).toBe(true);
  });

  it("never reads a property the degraded plan did not request", async () => {
    installHost(true);

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });

    /*
     * The load plan is what the host was asked for, so anything outside it was
     * never served. Reading it is what threw `PropertyNotLoaded` against a real
     * host; catching the throw afterwards would hide the defect rather than
     * remove it, and would still cost a round trip per paragraph per property.
     */
    const requested = new Set<string>(planAcquisitionLoads(ALL_ON, true).paragraphProperties);
    expect(READS.filter((property) => !requested.has(property))).toEqual([]);
  });

  it("reads a served list level, per-paragraph, when the host serves the rich scope", async () => {
    installHost(false);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const paragraph = context.formatting.paragraphs[0];
    // `listItem` cannot ride in the bulk request, so it is read afterwards for
    // the paragraphs the host reported as list items. The level arrives.
    expect(paragraph?.listLevel).toBe(2);
    expect(paragraph?.styleName).toBe("List Paragraph");
    expect(paragraph?.alignment).toBe("left");
    expect(paragraph?.fontName).toBe("Calibri");
    expect(paragraph?.unsupportedProperties ?? []).not.toContain("listLevel");
  });

  it("never reads listItem for a paragraph that is not a list item", async () => {
    installHost(false, false);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const paragraph = context.formatting.paragraphs[0];
    // The rich scope still arrived: a non-list paragraph no longer refuses it.
    expect(paragraph?.styleName).toBe("List Paragraph");
    // No level, and that is not a host limitation — the paragraph has no list.
    expect(paragraph?.listLevel).toBeNull();
    expect(paragraph?.unsupportedProperties ?? []).not.toContain("listLevel");
    // And the property was never requested at all, bulk or per-paragraph.
    expect(READS).not.toContain("listItem");
  });

  it("does not blame the host for a list level the degraded scope never requested", async () => {
    installHost(true);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    // In the degraded plan `listItem` is not requested, so a null list level is
    // a scope ToneForge chose, not a host limitation to report as unsupported.
    const paragraph = context.formatting.paragraphs[0];
    expect(paragraph?.listLevel).toBeNull();
    expect(paragraph?.unsupportedProperties ?? []).not.toContain("listLevel");
  });

  /*
   * Indentation. `0` is a *value* here, not an absence: Word reports a real zero
   * indent. Coercing it to null would tell a formatting check that the property
   * was not read, which is the one claim it must never make.
   */
  it("carries indentation into the DTO on a capable host", async () => {
    installHost(false);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const paragraph = context.formatting.paragraphs[0];
    expect(paragraph?.leftIndent).toBe(36);
    expect(paragraph?.rightIndent).toBe(0);
    expect(paragraph?.firstLineIndent).toBe(-18);
    // Never read, on any host: `keepWithNext` and `keepTogether` are properties of
    // `Word.ParagraphFormat`, which a `Word.Paragraph` cannot reach, and
    // `pageBreakBefore` has no home in the JavaScript API at all. "Not read" is
    // the honest answer, and it is the one that makes the analyzer skip those
    // comparisons rather than invent a value — and that the host is not blamed
    // for a property ToneForge never asked for.
    expect(paragraph?.keepNext).toBeNull();
    expect(paragraph?.keepLines).toBeNull();
    expect(paragraph?.pageBreakBefore).toBeNull();
    expect(paragraph?.unsupportedProperties ?? []).toEqual([]);
  });

  it("never reports a flow control as unsupported, because it never requests one", async () => {
    // Naming them here would blame a host for declining to serve a property the
    // acquisition does not ask for, which is the failure this list exists to
    // avoid — and it would do so on every host, including a capable one.
    installHost(false);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const unsupported = context.formatting.paragraphs[0]?.unsupportedProperties ?? [];
    expect(unsupported).not.toContain("keepNext");
    expect(unsupported).not.toContain("keepLines");
    expect(unsupported).not.toContain("pageBreakBefore");
  });

  it("does not blame the host for a property the degraded scope never requested", async () => {
    installHost(true);

    const context = await acquireAnalysisContext({
      profile: PROFILE,
      capabilities: ALL_ON,
    });

    const paragraph = context.formatting.paragraphs[0];
    expect(paragraph?.keepNext).toBeNull();
    expect(paragraph?.leftIndent).toBeNull();
    expect(paragraph?.unsupportedProperties ?? []).not.toContain("keepNext");
    expect(paragraph?.unsupportedProperties ?? []).not.toContain("leftIndent");
  });

  it("keeps text as the floor of every scope", () => {
    expect(planAcquisitionLoads(ALL_ON, true).paragraphProperties).toEqual([
      "text",
      "uniqueLocalId",
    ]);
  });

  /*
   * A refusal is remembered, so it costs one failed transaction per session
   * rather than one per scan. The observer rescans on every document change, so
   * without this a user typing in a document whose host refuses one property
   * family paid a full failed Word transaction per edit.
   */
  it("does not re-request a scope the host has already refused", async () => {
    // A host that refuses every rich request, which is the case worth caching:
    // without the memory, every scan pays the failed transaction again.
    installHost("always");

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    // Rich attempt, then the text-only retry.
    expect(TRANSACTIONS).toBe(2);

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    // One transaction only: the refusal is remembered, so the rich scope is
    // never requested again for this capability set.
    expect(TRANSACTIONS).toBe(3);

    // And it stays that way for every later scan in the session.
    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    expect(TRANSACTIONS).toBe(4);
  });

  it("re-probes the rich scope when the capabilities change", async () => {
    installHost("always");

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    expect(TRANSACTIONS).toBe(2);

    // A fresh probe result is new evidence. `prepareReformatHost` re-probes
    // before every Apply, so a host that gains the family must not stay written
    // off for the session.
    const reprobed: AnalysisCapabilities = { ...ALL_ON };
    await acquireAnalysisContext({ profile: PROFILE, capabilities: reprobed });
    // The rich scope is attempted again and refused again: 2 more transactions.
    expect(TRANSACTIONS).toBe(4);
  });

  it("keeps a successful rich scope successful across repeated scans", async () => {
    installHost(false);

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });
    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });

    // A capable host is never remembered as refusing, so no scan degrades.
    expect(TRANSACTIONS).toBe(3);
  });
});

/*
 * The load plan against a host that knows what a paragraph has.
 *
 * This is the check that survives the next bad name. The module declares its own
 * list of loadable properties so that a typo is a compile error, but a declared
 * list is only as good as the person who edited it: adding `"indent"` satisfies
 * the compiler, satisfies the module's own tests, and still degrades every real
 * scan. `HOST_PARAGRAPH_PROPERTIES` above is written independently, so the two
 * have to agree.
 *
 * The names excluded below are not an arbitrary set. Each of them has already
 * cost this repository a full paragraph-format family on a live host, which is
 * why this file exists.
 */
describe("the acquisition load plan against a real Word.Paragraph", () => {
  it("requests only property names a Word paragraph actually has", () => {
    // The property the module may request at all, not merely the ones the current
    // plan happens to ask for: a name added to a capability group tomorrow has to
    // pass this too.
    const unknown = LOADABLE_PARAGRAPH_PROPERTIES.filter(
      (property) => !HOST_PARAGRAPH_PROPERTIES.has(property),
    );
    expect(unknown).toEqual([]);
  });

  it("asks a capable host for nothing this host would refuse as a bad name", async () => {
    /*
     * The end-to-end version, and the one that would have caught 21ce84d.
     *
     * `installHost(false)` never refuses an optional family, so the only thing
     * that can fail the rich transaction is a name the host does not have. The
     * scan degrading here is the signal — silently, because
     * `acquireAnalysisContext` catches the failure and retries text-only exactly
     * as it does against a real host.
     */
    installHost(false);

    await acquireAnalysisContext({ profile: PROFILE, capabilities: ALL_ON });

    // One transaction means the rich request was accepted. Two means the host
    // rejected it and the fallback took over.
    expect(TRANSACTIONS).toBe(1);
    expect(READS).toEqual(expect.arrayContaining(["alignment", "leftIndent", "font"]));
  });

  it.each([
    ["paragraphFormat", "reached through a style, not a paragraph"],
    ["keepNext", "a Word.ParagraphFormat name, spelled the Word.js way"],
    ["keepLines", "a Word.ParagraphFormat name"],
    ["pageBreakBefore", "no JavaScript equivalent at all"],
  ])("never requests %s", (property) => {
    [
      planAcquisitionLoads(ALL_ON),
      planAcquisitionLoads(ALL_ON, true),
      ...(
        [
          "supportsStyles",
          "supportsListLevel",
          "supportsParagraphFormat",
          "supportsCharacterFormat",
        ] as const
      ).map((family) => planAcquisitionLoads({ ...ALL_ON, [family]: false })),
    ].forEach((plan) => {
      expect(plan.paragraphProperties).not.toContain(property);
      expect(plan.skipped).not.toContain(property);
    });
  });

  it("keeps the declared list free of duplicates, which would mask a rename", () => {
    // A duplicate here is invisible in every other assertion — the plan carries
    // the name twice and nothing says the second copy means something different.
    expect(new Set(LOADABLE_PARAGRAPH_PROPERTIES).size).toBe(LOADABLE_PARAGRAPH_PROPERTIES.length);
  });
});
