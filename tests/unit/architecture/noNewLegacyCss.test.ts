import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The legacy stylesheet may not grow.
 *
 * ADR-0130 decided that component styling is component-local — Fluent components
 * plus `makeStyles`/Griffel over `tokens.*` — and that `taskpane.css` shrinks to
 * four non-component concerns. The remaining `.tf-*` classes are legacy; a page
 * can quietly add another because a global class is the shortest path to a fix.
 *
 * The allowlist is generated from the stylesheet as it stands and is deleted from
 * as classes migrate. Extraction strips comments first, so a class named only in
 * a comment (such as an explanation of a removed surface) is not counted as a
 * declaration. Two assertions hold the direction:
 *
 * 1. the stylesheet declares nothing outside the allowlist, so the legacy layer
 *    cannot grow;
 * 2. the allowlist lists nothing the stylesheet no longer declares, so a migrated
 *    class is removed here in the same change. Without this the allowlist would
 *    become a record of everything ever written rather than a shrinking budget.
 *
 * Regenerate the file after a migration with the same extraction over the
 * stylesheet:
 *
 *   node -e "const fs=require('fs');const css=fs.readFileSync('src/taskpane/taskpane.css','utf8').replace(/\/\*[\s\S]*?\*\//g,'');const n=Array.from(css.matchAll(/\.(tf-[a-z0-9-]+)/g)).map(function(m){return m[1];}).filter(function(x){return x!==undefined;});fs.writeFileSync('tests/unit/architecture/legacyCssAllowlist.json',JSON.stringify(Array.from(new Set(n)).sort(),null,2)+String.fromCharCode(10));"
 */
const CSS_PATH = "src/taskpane/taskpane.css";
const ALLOWLIST_PATH = "tests/unit/architecture/legacyCssAllowlist.json";

/** Every `.tf-*` class token the stylesheet defines, sorted and deduplicated. */
function declaredLegacyClasses(): string[] {
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const names = Array.from(css.matchAll(/\.(tf-[a-z0-9-]+)/g))
    .map((match) => match[1])
    .filter((name): name is string => name !== undefined);
  return Array.from(new Set(names)).sort();
}

const allowlist = JSON.parse(readFileSync(ALLOWLIST_PATH, "utf8")) as string[];

describe("the legacy taskpane stylesheet", () => {
  it("declares no class outside the checked-in allowlist", () => {
    expect(declaredLegacyClasses().filter((name) => !allowlist.includes(name))).toEqual([]);
  });

  it("keeps the allowlist free of classes it no longer declares", () => {
    const declared = new Set(declaredLegacyClasses());
    expect(allowlist.filter((name) => !declared.has(name))).toEqual([]);
  });
});
