/**
 * The theme token layer, asserted rather than assumed.
 *
 * The v9 provider owns theming through `FluentProvider`, which writes design
 * tokens as CSS variables at the provider root. `taskpane.css` reads the same
 * variables and declares only sizes and spaces of its own.
 *
 * These tests pin the two things that can be checked without a browser. They
 * deliberately do **not** claim the rendering is correct: jsdom cannot compute
 * styles, so whether Word actually paints a component dark is a manual
 * verification step and is recorded as such in `docs/manual-verification.md`.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { webLightTheme } from "@fluentui/react-components";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "../../../src/taskpane/taskpane.css"), "utf8");
const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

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

describe("the stylesheet's colours", () => {
  it("are the Fluent theme's own, so there is one palette (UX-C4)", () => {
    const declared = [...cssWithoutComments.matchAll(/(--tf-[a-z0-9-]+)\s*:/g)].map(
      (match) => match[1] ?? "",
    );
    expect(declared.length).toBeGreaterThan(5);
    expect(declared.filter((name) => !/^--tf-(font|space|margin)-/.test(name))).toEqual([]);
    expect(cssWithoutComments).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?=[^{}]*;)/);
  });

  it("uses only names that are declared, or that Fluent declares", () => {
    const used = [...cssWithoutComments.matchAll(/var\(--([A-Za-z0-9-]+)/g)].map(
      (match) => match[1] ?? "",
    );
    const known = (name: string): boolean =>
      name.startsWith("tf-") ? cssWithoutComments.includes(`--${name}:`) : name in webLightTheme;
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((name) => !known(name))).toEqual([]);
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
