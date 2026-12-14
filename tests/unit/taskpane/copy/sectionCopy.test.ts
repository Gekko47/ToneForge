import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  MAX_HINT_WORDS,
  MAX_PILL_WORDS,
  MAX_REFUSAL_WORDS,
  MAX_THESIS_WORDS,
  SECTION_COPY,
  sentenceCount,
  wordCount,
} from "../../../../src/taskpane/copy/sectionCopy";

const ROOT = join(__dirname, "..", "..", "..", "..");
const TASKPANE = join(ROOT, "src", "taskpane");

/** Every .tsx under src/taskpane, recursively. */
function tsxFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

/** Strip comments so a doc naming `SECTION_COPY["..."]` is not read as a reference. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

function hasRegistryKey(key: string | null): key is string {
  return key !== null && Object.prototype.hasOwnProperty.call(SECTION_COPY, key);
}

/** Every `SECTION_COPY["key"]` read in a component. */
function registryReferences(): Set<string> {
  const referenced = new Set<string>();
  tsxFiles(TASKPANE).forEach((file) => {
    const source = withoutComments(readFileSync(file, "utf8"));
    const matches = Array.from(source.matchAll(/SECTION_COPY\[\s*["']([^"']+)["']\s*\]/g));
    matches.forEach((match) => {
      const key = match[1];
      if (key !== undefined) referenced.add(key);
    });
  });
  return referenced;
}

/** The registry key an expression reads, or null when it is not a registry read. */
function registryKeyOf(expression: ts.Expression | undefined): string | null {
  if (expression === undefined) return null;
  if (ts.isPropertyAccessExpression(expression)) return registryKeyOf(expression.expression);
  if (!ts.isElementAccessExpression(expression)) return null;
  const base = expression.expression;
  const argument = expression.argumentExpression;
  if (
    ts.isIdentifier(base) &&
    base.text === "SECTION_COPY" &&
    argument !== undefined &&
    (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
  ) {
    return argument.text;
  }
  return null;
}

interface SectionDescription {
  readonly file: string;
  readonly key: string | null;
  readonly source: string;
}

/** Every `Section`/`SettingsSectionCard` `description` prop in the tree. */
function sectionDescriptions(): SectionDescription[] {
  const found: SectionDescription[] = [];
  tsxFiles(TASKPANE).forEach((file) => {
    const source = withoutComments(readFileSync(file, "utf8"));
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node): void {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(sf);
        if (tag === "Section" || tag === "SettingsSectionCard") {
          node.attributes.properties.forEach((prop) => {
            if (ts.isJsxAttribute(prop) && prop.name.getText(sf) === "description") {
              const initializer = prop.initializer;
              const expression =
                initializer !== undefined && ts.isJsxExpression(initializer)
                  ? initializer.expression
                  : undefined;
              found.push({
                file: file.replace(/\\/g, "/"),
                key: registryKeyOf(expression),
                source: prop.getText(sf),
              });
            }
          });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  });
  return found;
}

/**
 * The budget is the point of the registry.
 *
 * Section prose grew to five sentences because nothing measured it. These
 * assertions are what make "shorter" a property of the tree rather than a
 * one-off edit: a new thesis over budget, or two sentences wearing one key, fails
 * here rather than in a review six months later.
 */
describe("section copy", () => {
  const entries = Object.entries(SECTION_COPY);

  it("holds every thesis within the word budget", () => {
    const over = entries
      .filter(([, copy]) => wordCount(copy.thesis) > MAX_THESIS_WORDS)
      .map(([id, copy]) => `${id} (${wordCount(copy.thesis)}): ${copy.thesis}`);
    expect(over).toEqual([]);
  });

  it("keeps every thesis to one sentence", () => {
    const multi = entries
      .filter(([, copy]) => sentenceCount(copy.thesis) !== 1)
      .map(([id, copy]) => `${id} (${sentenceCount(copy.thesis)}): ${copy.thesis}`);
    expect(multi).toEqual([]);
  });

  it("states something, rather than reserving a key", () => {
    const empty = entries.filter(([, copy]) => copy.thesis.trim() === "").map(([id]) => id);
    expect(empty).toEqual([]);
  });

  it("keeps the budgets ordered, so a looser limit cannot hide a longer one", () => {
    expect(MAX_PILL_WORDS).toBeLessThan(MAX_THESIS_WORDS);
    expect(MAX_THESIS_WORDS).toBeLessThanOrEqual(MAX_HINT_WORDS);
    expect(MAX_HINT_WORDS).toBeLessThan(MAX_REFUSAL_WORDS);
  });

  it("resolves every SECTION_COPY key a component references", () => {
    const referenced = registryReferences();
    // A vacuous scan would pass every assertion below while proving nothing.
    expect(referenced.size).toBeGreaterThan(0);
    expect([...referenced].filter((id) => !hasRegistryKey(id))).toEqual([]);
  });

  it("leaves no registry entry orphaned", () => {
    const referenced = registryReferences();
    expect(Object.keys(SECTION_COPY).filter((id) => !referenced.has(id))).toEqual([]);
  });

  it("resolves every Section and SettingsSectionCard description to a registry entry", () => {
    const descriptions = sectionDescriptions();
    // The walker's reach: both settings cards render a registry-backed description.
    expect(descriptions.some((entry) => entry.file.endsWith("/ScanningSettingsSection.tsx"))).toBe(
      true,
    );
    expect(descriptions.some((entry) => entry.file.endsWith("/StylingSettingsSection.tsx"))).toBe(
      true,
    );
    const unresolved = descriptions
      .filter((entry) => !hasRegistryKey(entry.key))
      .map((entry) => `${entry.file}: ${entry.source}`);
    expect(unresolved).toEqual([]);
  });

  it("is keyed page.section, so a surface can be found without opening a component", () => {
    const malformed = entries
      .filter(([id]) => !/^[a-z][a-zA-Z]*\.[a-z][a-zA-Z]*$/.test(id))
      .map(([id]) => id);
    expect(malformed).toEqual([]);
  });
});

describe("wordCount and sentenceCount", () => {
  it("counts a hyphenated compound once, as a reader hears it", () => {
    expect(wordCount("auto-fix off still reports")).toBe(4);
  });

  it("does not split on a decimal point or an abbreviation", () => {
    expect(sentenceCount("Use 1.5 lines, e.g. the house default.")).toBe(1);
  });

  it("counts a real sentence end", () => {
    expect(sentenceCount("One sentence. Another one.")).toBe(2);
  });

  it("does not count the same sentence twice for a trailing stop", () => {
    expect(sentenceCount("Check what ToneForge may change.")).toBe(1);
  });
});
