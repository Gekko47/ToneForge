// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

// `tests/setup.ts` restores baseline globals and clears ToneForge-owned storage after
// every test. These two sequential tests prove that contract: the first leaks state,
// the second would see it unless the setup-level afterEach cleaned it up.
describe("global test setup isolation", () => {
  it("leaks state that the setup must clean up", () => {
    window.localStorage.setItem("ToneForge.LeakProbe", "1");
    (
      globalThis as { Office?: unknown; Word?: unknown; __toneforgeAllowRealFetch?: boolean }
    ).Office = { addin: "leaked" };
    (globalThis as { Office?: unknown; Word?: unknown; __toneforgeAllowRealFetch?: boolean }).Word =
      { run: "leaked" };
    (
      globalThis as { Office?: unknown; Word?: unknown; __toneforgeAllowRealFetch?: boolean }
    ).__toneforgeAllowRealFetch = true;
  });

  it("sees baseline globals, no leaked ToneForge storage, and rejects unknown fetches", async () => {
    const host = globalThis as {
      Office?: { run?: unknown; roamingSettings?: unknown; addin?: unknown };
      Word?: { run?: unknown };
      __toneforgeAllowRealFetch?: boolean;
    };

    expect(typeof host.Word?.run).toBe("function");
    expect(host.Word?.run).not.toBe("leaked");
    expect(host.__toneforgeAllowRealFetch).toBeUndefined();
    expect(host.Office?.run).toBeUndefined();
    expect(host.Office?.roamingSettings).toBeDefined();
    expect(host.Office?.addin).toBeUndefined();
    expect(window.localStorage.getItem("ToneForge.LeakProbe")).toBeNull();

    /*
     * Reset restores the strict default host, not merely replacement globals:
     * an unloaded client property still returns OfficeMockObject's sentinel
     * and only becomes readable after load(...) + sync().
     */
    const word = host.Word as {
      run: (func: (context: Office.Context) => Promise<void>) => Promise<void>;
    };
    await word.run(async (context) => {
      const body = context.document.body;
      expect(body.text).toBe("Error, property was not loaded");
      body.load("text");
      expect(body.text).toBe("Error, context.sync() was not called");
      await context.sync();
      expect(body.text).toBe("");
    });

    await expect(fetch("https://example.invalid/unmatched")).rejects.toThrow(
      "Unexpected network request in tests",
    );
  });
});
