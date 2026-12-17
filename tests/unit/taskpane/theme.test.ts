/**
 * The theme token layer, asserted rather than assumed.
 *
 * The v9 provider owns theming through `FluentProvider`, which writes design
 * tokens as CSS variables at the provider root. The `--tf-*` tokens in
 * `taskpane.css` remain for components that have not yet migrated to v9 — they
 * flip with the `tf-theme-dark`/`tf-theme-light` classes the provider applies
 * to the document element.
 *
 * These tests pin the two things that can be checked without a browser. They
 * deliberately do **not** claim the rendering is correct: jsdom cannot compute
 * styles, so whether Word actually paints a component dark is a manual
 * verification step and is recorded as such in `docs/manual-verification.md`.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "../../../src/taskpane/taskpane.css"), "utf8");
const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

interface CssBlock {
  selectors: string[];
  body: string;
}

function cssBlocks(source: string): CssBlock[] {
  const blocks: CssBlock[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const selectorText = (match[1] ?? "").trim();
    if (selectorText.startsWith("@")) continue;
    blocks.push({
      selectors: selectorText.split(",").map((selector) => selector.trim()),
      body: match[2] ?? "",
    });
  }
  return blocks;
}

const BLOCKS = cssBlocks(cssWithoutComments);

function tokensDeclaredFor(predicate: (selector: string) => boolean): Set<string> {
  const tokens = new Set<string>();
  BLOCKS.forEach((block) => {
    if (!block.selectors.some(predicate)) return;
    for (const match of block.body.matchAll(/(--tf-[a-z0-9-]+)\s*:/g)) {
      if (match[1] !== undefined) tokens.add(match[1]);
    }
  });
  return tokens;
}

const ROOT_SHARED = tokensDeclaredFor((selector) => selector === ":root");
const LIGHT_THEME = tokensDeclaredFor((selector) => selector === ".tf-theme-light");
const DARK_THEME = tokensDeclaredFor((selector) => selector === ".tf-theme-dark");
const EFFECTIVE_LIGHT = new Set([...ROOT_SHARED, ...LIGHT_THEME]);
const EFFECTIVE_DARK = new Set([...ROOT_SHARED, ...DARK_THEME]);

function tsxFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

function stripTsComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

describe("theme tokens", () => {
  it("declares the same tokens in both themes", () => {
    // A token added to one theme and not the other resolves to nothing in the
    // other, and `var(--tf-x)` with no fallback renders as inherited — which
    // looks like a component that ignored the theme rather than a missing
    // declaration. Shared `:root` tokens (type and spacing) are in both.
    expect([...EFFECTIVE_DARK].sort()).toEqual([...EFFECTIVE_LIGHT].sort());
    expect(LIGHT_THEME.size).toBeGreaterThan(0);
  });

  it("covers the roles the components reach for", () => {
    // The set the stylesheet and the components actually use. A new role needs
    // a new token here, not a literal.
    ["--tf-bg", "--tf-surface", "--tf-text", "--tf-muted", "--tf-border", "--tf-accent"].forEach(
      (token) => expect(EFFECTIVE_LIGHT.has(token)).toBe(true),
    );
    // Status colours: the results and warnings the pane renders.
    ["--tf-danger", "--tf-success", "--tf-warning-bg", "--tf-warning-border"].forEach((token) =>
      expect(EFFECTIVE_LIGHT.has(token)).toBe(true),
    );
  });

  it("declares every --tf-* variable the stylesheet uses in both themes", () => {
    const used = Array.from(cssWithoutComments.matchAll(/var\((--tf-[a-z0-9-]+)/g))
      .map((match) => match[1])
      .filter((token): token is string => token !== undefined);
    const unique = Array.from(new Set(used)).sort();
    expect(unique.length).toBeGreaterThan(10);

    // A use with no declaration in one theme resolves to the inherited value,
    // which is how an undefined `--tf-text-muted` survived even though the
    // stylesheet had `--tf-muted`.
    expect(unique.filter((token) => !EFFECTIVE_LIGHT.has(token))).toEqual([]);
    expect(unique.filter((token) => !EFFECTIVE_DARK.has(token))).toEqual([]);
  });
});

describe("components do not hardcode colours", () => {
  it("has no colour literal in a taskpane component", () => {
    const files = tsxFiles(join(here, "../../../src/taskpane"));
    expect(files.length).toBeGreaterThan(5);

    const offenders = files.flatMap((file) => {
      const source = stripTsComments(readFileSync(file, "utf8"));
      return /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(source)
        ? [file.replace(/\\/g, "/")]
        : [];
    });

    expect(offenders).toEqual([]);
  });

  it("keeps the brand ramp in the theme module, where both themes are built", () => {
    const theme = readFileSync(
      join(here, "../../../src/taskpane/theme/toneForgeTheme.ts"),
      "utf8",
    ) as string;
    expect(theme).toContain("#0078D4");
    expect(theme).toContain("createLightTheme");
    expect(theme).toContain("createDarkTheme");
  });
});
