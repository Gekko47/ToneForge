/**
 * Fluent and Tabster must share one copy of keyborg.
 *
 * Every copy numbers its users k1, k2… in one list on the window, so two copies
 * overwrite each other. Unmounting a page then switched focus tracking off while
 * Tabster still relied on it, and Tab could not get past the Back button on the
 * Protection and Help pages.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("the focus tracker", () => {
  it("is installed once", () => {
    const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
      packages: Record<string, unknown>;
    };
    const copies = Object.keys(lock.packages).filter((path) => /(^|\/)keyborg$/.test(path));

    expect(copies).toHaveLength(1);
  });
});
