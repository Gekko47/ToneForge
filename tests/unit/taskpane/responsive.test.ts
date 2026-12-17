/**
 * Responsive behaviour is a layout property, and jsdom computes no layout.
 *
 * The plan's P11 gate is "no horizontal scrollbar in a normal workflow" (spec
 * §33, criterion 18). A test cannot measure a scrollbar, but it can assert the
 * one structural cause of one: a `space-between` flex row whose two ends cannot
 * wrap. At 320px the pane is routinely docked narrow, and a row that keeps its
 * ends on one line pushes the wider end past the pane edge — which is exactly
 * the horizontal scroll the gate forbids.
 *
 * So the guard is the invariant, not the pixel: every `justifyContent:
 * "space-between"` style block in the pane — TSX style objects and CSS rules
 * alike — must also declare wrapping. The primitives that already wrap pass
 * unchanged; the Home rows and MetadataRow were given `flexWrap` in P11, and
 * the CSS rules were brought under the same guard in S15.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..", "..");
const TASKPANE = join(ROOT, "src", "taskpane");
const STYLESHEET = join(TASKPANE, "taskpane.css");

/** Every .tsx under src/taskpane, recursively. */
function tsxFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

/** Strips comments so a doc naming the pattern is not read as the pattern. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/**
 * Parse TypeScript source and extract all style object literals that contain
 * `justifyContent: "space-between"`. Uses the TypeScript AST so nested
 * makeStyles rules and inline style objects with template expressions are
 * handled correctly — a naive brace-matching regex would miss those.
 */
function spaceBetweenBlocks(source: string): string[] {
  const results: string[] = [];
  const sf = ts.createSourceFile("test.tsx", source, ts.ScriptTarget.Latest, true);

  function visit(node: ts.Node): void {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
      const propName = node.name.text;
      if (propName === "justifyContent") {
        // Walk up to find the enclosing style object
        const parent = node.parent;
        if (parent && ts.isObjectLiteralExpression(parent)) {
          // Check if this object has flexWrap
          const hasFlexWrap = parent.properties.some(
            (p) =>
              ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "flexWrap",
          );
          if (!hasFlexWrap) {
            results.push(parent.getText(sf));
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return results;
}

interface CssRule {
  selectors: string[];
  body: string;
}

function cssRules(): CssRule[] {
  const source = withoutComments(readFileSync(STYLESHEET, "utf8"));
  const rules: CssRule[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const selectorText = (match[1] ?? "").trim();
    if (selectorText.startsWith("@")) continue;
    rules.push({
      selectors: selectorText.split(",").map((selector) => selector.trim()),
      body: match[2] ?? "",
    });
  }
  return rules;
}

/** CSS selectors that justify with space-between but never declare wrapping. */
function cssSpaceBetweenOffenders(): string[] {
  const rules = cssRules();
  const wrappingSelectors = new Set<string>();
  rules.forEach((rule) => {
    if (/flex-wrap\s*:\s*wrap\b/.test(rule.body)) {
      rule.selectors.forEach((selector) => wrappingSelectors.add(selector));
    }
  });
  return rules
    .filter((rule) => /justify-content\s*:\s*space-between\b/.test(rule.body))
    .flatMap((rule) => rule.selectors)
    .filter((selector) => !wrappingSelectors.has(selector));
}

describe("responsive layout in the task pane", () => {
  it("wraps every space-between flex row, so neither end can overflow the pane", () => {
    const offenders = tsxFiles(TASKPANE).flatMap((file) => {
      const source = withoutComments(readFileSync(file, "utf8"));
      return spaceBetweenBlocks(source).map(() => file.replace(/\\/g, "/"));
    });

    // Read back as an array so a failure names the files rather than a count.
    expect(offenders).toEqual([]);
  });

  it("wraps every CSS space-between rule as well, including the legacy stylesheet", () => {
    expect(cssSpaceBetweenOffenders()).toEqual([]);
  });
});
