/**
 * Contract for the shared Word host helper and the default test host.
 *
 * These assertions pin the Office.js boundary the Phase 2 migration is built
 * on: the host exposes `Word.run`, never `Office.run`; enums are present; an
 * unloaded client property is not readable until `load(...)` + `sync()`; and
 * install/restore leave the previous globals exactly as they found them.
 */

import { describe, expect, it } from "vitest";
import { createWordHost, installWordHost, restoreHostGlobals } from "../../helpers/wordHost";

type Globals = { Office?: unknown; Word?: unknown };

describe("the shared Word host helper", () => {
  it("exposes Word.run backed by the OfficeMockObject context and no Office.run", async () => {
    const host = createWordHost();
    expect(typeof host.Word.run).toBe("function");
    expect(host.Office.run).toBeUndefined();

    const result = await host.Word.run(async (context) => {
      expect(context).toBe(host.context);
      return "ran";
    });
    expect(result).toBe("ran");
  });

  it("provides the Word enums the add-in reads", () => {
    const host = createWordHost();
    expect(host.Office.InsertBreakBehavior).toEqual({
      Paragraph: 0,
      LineBreak: 1,
      PageBreak: 2,
    });
    expect(host.Office.AsyncResultStatus).toEqual({ Succeeded: 0, Failed: 1 });
    expect(host.Word.BreakType).toEqual({
      NextParagraph: 0,
      LineBreak: 1,
      PageBreak: 2,
    });
    expect(host.Word.InsertLocation).toEqual({
      Before: 0,
      After: 1,
      Start: 2,
      End: 3,
      Replace: 4,
    });
  });

  it("fails a read before load/sync and serves it after load + sync", async () => {
    const host = createWordHost({
      context: {
        document: { body: { text: "hello" } },
      },
    });

    type LoadableBody = { text: unknown; load: (property: string) => unknown };
    await host.Word.run(async (context) => {
      const body = (context as unknown as { document: { body: LoadableBody } }).document.body;
      // OfficeMockObject returns its "not loaded" sentinel rather than the value.
      expect(body.text).toBe("Error, property was not loaded");

      body.load("text");
      expect(body.text).toBe("Error, context.sync() was not called");

      await context.sync();
      expect(body.text).toBe("hello");
    });
  });

  it("bypasses only context.host and document.id, leaving ordinary client properties gated", async () => {
    const host = createWordHost({
      context: {
        host: { name: "Word", version: "16.0" },
        document: {
          id: "doc-metadata-1",
          body: { text: "seeded body" },
          styles: { name: "Heading1", items: [] },
        },
      },
    });

    type SeededDocument = {
      id: unknown;
      body: { text: unknown; load: (property: string) => unknown };
      styles: { name: unknown };
    };

    await host.Word.run(async (context) => {
      const seeded = context as unknown as {
        host: { name: string; version: string };
        document: SeededDocument;
      };

      /*
       * Deliberate metadata bypass: production reads `context.host`
       * (`capabilityProbe`) and `document.id` (`documentReader`,
       * `selectionScope`) without a `load`. `document.id` is not independently
       * host-verified; this pins production's existing read path, not a
       * real-Word contract.
       */
      expect(seeded.host).toEqual({ name: "Word", version: "16.0" });
      expect(seeded.document.id).toBe("doc-metadata-1");

      // Only `context.host` and `document.id` bypass load gating; ordinary
      // seeded client properties still return the not-loaded sentinel.
      expect(seeded.document.body.text).toBe("Error, property was not loaded");
      expect(seeded.document.styles.name).toBe("Error, property was not loaded");

      seeded.document.body.load("text");
      expect(seeded.document.body.text).toBe("Error, context.sync() was not called");
      await context.sync();
      expect(seeded.document.body.text).toBe("seeded body");
      expect(seeded.document.styles.name).toBe("Error, property was not loaded");
    });
  });

  it("strips run from office overrides so Office.run cannot be reintroduced", () => {
    const hostileOffice = {
      run: () => "should-not-run",
      roamingSettings: { get: () => undefined, set: () => undefined },
    };
    const host = createWordHost({
      // @ts-expect-error — run is disallowed in the typed office overrides
      office: hostileOffice,
    });

    expect(host.Office.run).toBeUndefined();
    expect("run" in host.Office).toBe(false);
    expect(host.Office.roamingSettings).toBe(hostileOffice.roamingSettings);
  });

  it("cannot override Word.run through word overrides", async () => {
    const hostileWord = { run: () => "should-not-run" };
    const host = createWordHost({
      // @ts-expect-error — run is disallowed in the typed word overrides
      word: hostileWord,
    });

    const result = await host.Word.run(async (context) => context === host.context);
    expect(result).toBe(true);
    expect(host.Word.BreakType).toEqual({
      NextParagraph: 0,
      LineBreak: 1,
      PageBreak: 2,
    });
  });

  it("installs and restores prior globalThis.Office / Word exactly", () => {
    const globals = globalThis as Globals;
    const priorOffice = { sentinel: "prior-office" };
    const priorWord = { sentinel: "prior-word" };
    globals.Office = priorOffice;
    globals.Word = priorWord;

    try {
      const host = createWordHost();
      const restore = installWordHost(host);

      expect(globals.Office).toBe(host.Office);
      expect(globals.Word).toBe(host.Word);
      expect((globals.Office as { run?: unknown }).run).toBeUndefined();

      restore();
      expect(globals.Office).toBe(priorOffice);
      expect(globals.Word).toBe(priorWord);
    } finally {
      restoreHostGlobals({ Office: undefined, Word: undefined });
    }
  });

  it("restore deletes globals that were absent before install", () => {
    const globals = globalThis as Globals;
    delete globals.Office;
    delete globals.Word;
    const restore = installWordHost(createWordHost());
    expect(globals.Word).toBeDefined();

    restore();
    expect(globals.Office).toBeUndefined();
    expect(globals.Word).toBeUndefined();
  });
});

describe("the default test host", () => {
  it("exposes Word.run, never Office.run, and exact enum values", () => {
    const globals = globalThis as {
      Office?: {
        run?: unknown;
        InsertBreakBehavior?: unknown;
        AsyncResultStatus?: unknown;
        roamingSettings?: unknown;
      };
      Word?: { run?: unknown; BreakType?: unknown; InsertLocation?: unknown };
    };
    expect(typeof globals.Word?.run).toBe("function");
    expect(globals.Office?.run).toBeUndefined();
    expect("run" in (globals.Office ?? {})).toBe(false);
    expect(globals.Office?.InsertBreakBehavior).toEqual({
      Paragraph: 0,
      LineBreak: 1,
      PageBreak: 2,
    });
    expect(globals.Office?.AsyncResultStatus).toEqual({ Succeeded: 0, Failed: 1 });
    expect(globals.Word?.BreakType).toEqual({
      NextParagraph: 0,
      LineBreak: 1,
      PageBreak: 2,
    });
    expect(globals.Word?.InsertLocation).toEqual({
      Before: 0,
      After: 1,
      Start: 2,
      End: 3,
      Replace: 4,
    });
    expect(globals.Office?.roamingSettings).toBeDefined();
  });

  it("enforces the load/sync sentinel sequence through the installed default Word.run", async () => {
    const globals = globalThis as {
      Word?: { run: (func: (context: Office.Context) => Promise<void>) => Promise<void> };
    };
    const word = globals.Word;
    expect(word).toBeDefined();

    await word?.run(async (context) => {
      const body = context.document.body;
      expect(body.text).toBe("Error, property was not loaded");
      body.load("text");
      expect(body.text).toBe("Error, context.sync() was not called");
      await context.sync();
      expect(body.text).toBe("");
    });
  });

  it("exposes seeded context.host metadata before load on the default host", async () => {
    const globals = globalThis as {
      Word?: { run: (func: (context: Office.Context) => Promise<void>) => Promise<void> };
    };
    await globals.Word?.run(async (context) => {
      const seeded = context as unknown as { host: { name: string; version: string } };
      expect(seeded.host).toEqual({ name: "Word", version: "16.0" });
    });
  });
});
