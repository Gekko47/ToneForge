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
      Word?: unknown;
      __toneforgeAllowRealFetch?: boolean;
    };

    expect(host.Word).toBeUndefined();
    expect(host.__toneforgeAllowRealFetch).toBeUndefined();
    expect(typeof host.Office?.run).toBe("function");
    expect(host.Office?.roamingSettings).toBeDefined();
    expect(host.Office?.addin).toBeUndefined();
    expect(window.localStorage.getItem("ToneForge.LeakProbe")).toBeNull();

    await expect(fetch("https://example.invalid/unmatched")).rejects.toThrow(
      "Unexpected network request in tests",
    );
  });
});
