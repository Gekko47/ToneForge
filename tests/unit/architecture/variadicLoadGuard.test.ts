/**
 * A tree-wide guard against the variadic `load` call, plus the honest record of
 * what the mock audit found.
 *
 * ADR-0100 records a defect that 2 350 tests could not see: `Range.load` was
 * declared variadic so that `load("text", "start", "end")` would typecheck, and
 * the host — which takes one argument — loaded only `"text"`. The failure
 * arrived as "The property 'start' is not available" in a real Word.
 *
 * The two mocks involved were each *more permissive than the host*. A mock that
 * is more permissive than the host cannot catch a call the host will not
 * honour, which is why the fix is a **rule over the source** rather than another
 * mock: the two call sites are now correct, and this test is what keeps the next
 * one correct on a path whose mock is still a bare `vi.fn()`.
 *
 * The rule reads the TypeScript AST rather than regexes over lines: a call split
 * across lines, or with a computed argument the old regex could not match, is
 * still a call the host truncates.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry) && !entry.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function parse(file: string, text: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

function normalize(file: string): string {
  return file.replace(/\\/g, "/");
}

function isLoadCallee(expression: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text === "load";
  if (ts.isElementAccessExpression(expression)) {
    const argument = expression.argumentExpression;
    return ts.isStringLiteral(argument) && argument.text === "load";
  }
  return false;
}

/**
 * Every `.load(...)` call in `text` that passes more than one positional
 * argument, or spreads its arguments. Office.js accepts one argument — a string
 * or an array of strings — and silently drops the rest.
 */
function variadicLoads(file: string, text: string): string[] {
  const sourceFile = parse(file, text);
  const offenders: string[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && isLoadCallee(node.expression)) {
      const spread = node.arguments.some(ts.isSpreadElement);
      if (node.arguments.length > 1 || spread) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        offenders.push(`${normalize(file)}:${line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return offenders;
}

function isViFn(expression: ts.Expression): boolean {
  if (ts.isCallExpression(expression)) {
    const callee = expression.expression;
    if (
      ts.isPropertyAccessExpression(callee) &&
      callee.name.text === "fn" &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === "vi"
    ) {
      return true;
    }
    if (ts.isPropertyAccessExpression(callee)) return isViFn(callee.expression);
    return false;
  }
  if (ts.isPropertyAccessExpression(expression)) return isViFn(expression.expression);
  return false;
}

function propertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

/** Files that still declare a bare `load: vi.fn()` double, ignoring comments. */
function bareLoadDoubleFiles(): string[] {
  const files: string[] = [];

  for (const file of sourceFiles("tests")) {
    const sourceFile = parse(file, readFileSync(file, "utf8"));
    let found = false;

    const visit = (node: ts.Node): void => {
      if (found) return;
      if (
        ts.isPropertyAssignment(node) &&
        propertyName(node.name) === "load" &&
        ts.isCallExpression(node.initializer) &&
        isViFn(node.initializer)
      ) {
        found = true;
        return;
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    if (found) files.push(normalize(file));
  }

  return files.sort();
}

/*
 * The per-test doubles that are still bare `vi.fn()`. Each is on a path the
 * first test in this file guards — no production module reaches one with a
 * variadic call — and each is in a test that builds its own host shape on
 * purpose. Listed explicitly so a new permissive double is a decision rather
 * than a silent addition, and a removed one fails the equality check below.
 *
 * `tests/unit/word/protectionApply.test.ts` is here because OfficeMockObject
 * treats arrays as raw values: its paragraph item's scalar fields are not
 * independently load-gated once `paragraphs.items` is loaded, so the paragraph
 * keeps `load: vi.fn()`. It migrated to the shared helper for the host envelope
 * only; incremental boundary migration does not remove the allowlist entry yet.
 */
const PERMISSIVE_DOUBLE_ALLOWLIST: readonly string[] = [
  "tests/integration/reformatOrchestrator.test.ts",
  "tests/integration/semanticReviewApply.test.ts",
  // Same host shape as semanticReviewApply, with a ranged write.
  "tests/integration/valueAlignmentApply.test.ts",
  "tests/unit/analysis/analysisContext.test.ts",
  "tests/unit/word/analysisAcquisitionCoordinates.test.ts",
  "tests/unit/word/capabilityProbe.test.ts",
  "tests/unit/word/documentObserver.test.ts",
  "tests/unit/word/documentReader.test.ts",
  "tests/unit/word/protectionApply.test.ts",
  "tests/unit/word/revisionAdapter.apply.test.ts",
  "tests/unit/word/revisionAdapter.test.ts",
  "tests/unit/word/revisionInspection.test.ts",
  "tests/unit/word/sourceLocator.test.ts",
  "tests/unit/word/structuredSnapshot.test.ts",
];

describe("the variadic load guard", () => {
  it("detects every shape of variadic load, not just one-line literals", () => {
    const source = [
      'range.load("text", "start");',
      "range.load(",
      '  "text",',
      '  "start"',
      ");",
      'const name = ["text"];',
      'range.load(name[0], "start");',
      "range.load(...names);",
      '// range.load("text", "start")',
      'range.load(["text", "start"]);',
      'range.load("text");',
    ].join("\n");

    expect(variadicLoads("probe.ts", source)).toEqual([
      "probe.ts:1",
      "probe.ts:2",
      "probe.ts:7",
      "probe.ts:8",
    ]);
  });

  it("no module calls load with more than one positional argument", () => {
    const offenders = sourceFiles("src").flatMap((file) =>
      variadicLoads(file, readFileSync(file, "utf8")),
    );

    /*
     * Not a style rule. Office.js takes one argument and silently drops the
     * rest, so the call typechecks only because someone widened the
     * declaration — and the consequence is a read of a property the host never
     * loaded, which surfaces in a Word as an unrelated-sounding error. Read it
     * as "pass an array".
     */
    expect(offenders).toEqual([]);
  });

  it("the declaration that allowed it is no longer variadic", () => {
    const declarations = readFileSync("src/types/office.d.ts", "utf8");

    // `...props` on a `load` is the defect's root: widen it and any call becomes
    // legal, including the ones the host rejects.
    expect(declarations).not.toMatch(/load: \(\.\.\./);
  });

  it("every remaining bare load double is on a path with no variadic call", () => {
    /*
     * The audit's conclusion, now asserted with a real list rather than a
     * non-empty check. The shared mock in `tests/setup.ts` uses faithful
     * doubles; per-test doubles that remain are listed above, each on a path
     * this file's `src` scan keeps free of variadic calls. Rewriting every
     * per-test double would have changed a green suite to defend against a
     * defect no longer present anywhere.
     */
    const permissive = bareLoadDoubleFiles();

    // The shared mock must never go back to a permissive double.
    expect(permissive).not.toContain("tests/setup.ts");
    expect(permissive).toEqual([...PERMISSIVE_DOUBLE_ALLOWLIST].sort());
  });
});
