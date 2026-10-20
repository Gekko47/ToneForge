/**
 * Control sizing is a layout property, and jsdom computes no layout.
 *
 * The pane can be docked narrower than 320 px, so any style that refuses to go
 * below a pixel floor wider than that overflows the pane instead of reflowing.
 * A test cannot measure an overflow, but it can assert the one structural cause
 * of one: a pixel `min-width`, a pixel `width`, or a flex basis wider than the
 * pane's narrowest dock.
 *
 * The ceiling is 200 px rather than 320: a control that claims 200 px of floor
 * still has room for the pane's own padding, a label and a scrollbar in a 320 px
 * dock, and anything above that does not. Small pixel values are legitimate and
 * pass — a 24 px checkbox indicator and a 1 px hairline both belong.
 *
 * Chrome-only `min(100%, 240px)` grid tracks are the sanctioned way to keep a
 * two-column layout in a wide pane without a floor in a narrow one, so a
 * `minmax(min(100%, Npx), 1fr)` track is allowed: the inner `min()` is what
 * makes the floor negotiable.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const TASKPANE = join(__dirname, "..", "..", "..", "src", "taskpane");
const CEILING = 200;

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(tsx|css)$/.test(full) ? [full] : [];
  });
}

/** Strips comments so a doc explaining the rule is not read as breaking it. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

interface Oversized {
  file: string;
  declaration: string;
  pixels: number;
}

/** Every declaration that puts a hard pixel floor at or above the ceiling. */
function oversized(dir: string): Oversized[] {
  const patterns: readonly RegExp[] = [
    // `minWidth: 240`, `minWidth: "240px"`, `min-width: 240px`
    /(?:minWidth|min-width)\s*:\s*["']?(\d+)(?:px)?/g,
    // `flex: "1 1 280px"` — the basis is a floor when the item cannot shrink
    /flex\s*:\s*["']\d+\s+\d+\s+(\d+)px["']/g,
    // `width: 320px`, `width: "320px"` — but not `maxWidth` or `minWidth`
    /(?:^|[^-\w])(?:width)\s*:\s*["']?(\d+)px["']?/g,
  ];
  return sourceFiles(dir).flatMap((file) => {
    /*
     * Media queries are stripped first. `@media (min-width: 480px)` asks for a
     * wide pane instead of refusing a narrow one, so its `min-width` is the
     * opposite of the declaration this guard is looking for.
     */
    const source = withoutComments(readFileSync(file, "utf8")).replace(/@media[^{]*\{/g, "{");
    return patterns.flatMap((pattern) =>
      [...source.matchAll(pattern)]
        .map((match) => ({
          file: file.replace(/\\/g, "/"),
          declaration: match[0].trim(),
          pixels: Number(match[1]),
        }))
        .filter((entry) => Number.isFinite(entry.pixels) && entry.pixels > CEILING),
    );
  });
}

describe("control sizing in the task pane", () => {
  it("declares no pixel floor or fixed width wider than the narrowest dock", () => {
    // Read back as an array so a failure names the declaration, not a count.
    expect(oversized(TASKPANE)).toEqual([]);
  });

  it("keeps a two-column grid negotiable rather than floored", () => {
    const css = readFileSync(join(TASKPANE, "taskpane.css"), "utf8");
    const tracks = [...css.matchAll(/grid-template-columns\s*:\s*([^;]+);/g)].map(
      (match) => match[1] ?? "",
    );
    // A bare `max-content` column cannot shrink; every other track is a
    // fraction, a length the pane can negotiate, or a `min()`-wrapped floor.
    const floored = tracks.filter((track) => /minmax\(\s*\d+px/.test(track));
    expect(floored).toEqual([]);
  });
});
