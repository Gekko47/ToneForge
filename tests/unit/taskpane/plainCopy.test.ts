/**
 * The words on screen, read from the source (UX-W1, W2, W6): no explanation under a
 * heading, no over-long title, button or warning, and no name the pane has given up.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(process.cwd(), "src/taskpane");
/** Names that belong to the code. An author has never heard of them. */
const OLD_NAMES =
  /\b(?:semantic|deterministic|consistency check|LLM|adjudicat\w*|broker|governance|heuristic|provenance|occurrence)\b/i;
/** What the author reads: these attributes, and the text between tags. */
const READ_ALOUD = new Set(["label", "aria-label", "title", "hint", "placeholder", "help"]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4"]);

interface Said {
  readonly place: string;
  readonly text: string;
}

const sources = (readdirSync(ROOT, { recursive: true }) as string[])
  .filter((file) => file.endsWith(".tsx"))
  .map((file) =>
    ts.createSourceFile(
      file,
      readFileSync(path.join(ROOT, file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    ),
  );

const plain = (text: string): string => text.replace(/&\w+;/g, "'").replace(/\s+/g, " ").trim();
const wordsIn = (text: string): number => text.split(" ").length;

/** The fixed words directly inside an element. Null when some of them are worked out. */
function fixedText(node: ts.JsxElement): string | null {
  const parts = node.children.map((child) => {
    if (ts.isJsxText(child)) return child.text;
    if (!ts.isJsxExpression(child)) return null;
    if (child.expression === undefined) return "";
    return ts.isStringLiteral(child.expression) ? child.expression.text : null;
  });
  return parts.includes(null) ? null : plain(parts.join(""));
}

function everyNode(visit: (node: ts.Node, place: string) => void): void {
  sources.forEach((source) => {
    const walk = (node: ts.Node): void => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      visit(node, `${source.fileName.replace(/\\/g, "/")}:${line + 1}`);
      node.forEachChild(walk);
    };
    walk(source);
  });
}

const tagOf = (node: ts.JsxElement): string => node.openingElement.tagName.getText();

function elements(tags: ReadonlySet<string>): Said[] {
  const found: Said[] = [];
  everyNode((node, place) => {
    if (!ts.isJsxElement(node) || !tags.has(tagOf(node))) return;
    const text = fixedText(node);
    if (text !== null && text !== "") found.push({ place, text });
  });
  return found;
}

describe("the words on screen", () => {
  it("keeps titles to 60 characters and buttons to 30", () => {
    expect(elements(HEADINGS).filter(({ text }) => text.length > 60)).toEqual([]);
    expect(elements(new Set(["Button"])).filter(({ text }) => text.length > 30)).toEqual([]);
  });

  it("keeps a warning to 20 words", () => {
    expect(elements(new Set(["Notice"])).filter(({ text }) => wordsIn(text) > 20)).toEqual([]);
  });

  it("puts no explanation straight under a heading", () => {
    const found: Said[] = [];
    everyNode((node, place) => {
      if (!ts.isJsxElement(node) || !HEADINGS.has(tagOf(node))) return;
      const siblings =
        ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)
          ? node.parent.children.filter((child) => !ts.isJsxText(child) || plain(child.text) !== "")
          : [];
      const at = siblings.indexOf(node);
      const [next, then] = [siblings[at + 1], siblings[at + 2]];
      // Followed by a button, it says what has happened and what to do: a state, not a helper.
      if (then?.getText().includes("<Button") === true) return;
      if (next === undefined || !ts.isJsxElement(next) || tagOf(next) !== "p") return;
      const text = fixedText(next);
      if (text !== null) found.push({ place, text });
    });
    expect(found).toEqual([]);
  });

  it("uses no name that belongs to the code", () => {
    const found: Said[] = [];
    const look = (text: string, place: string): void => {
      if (OLD_NAMES.test(text)) found.push({ place, text: plain(text) });
    };
    everyNode((node, place) => {
      if (ts.isJsxText(node)) look(node.text, place);
      if (!ts.isJsxAttribute(node) || !READ_ALOUD.has(node.name.getText())) return;
      node.initializer?.forEachChild(function strings(child): void {
        if (ts.isStringLiteralLike(child)) look(child.text, place);
        child.forEachChild(strings);
      });
      if (node.initializer !== undefined && ts.isStringLiteral(node.initializer)) {
        look(node.initializer.text, place);
      }
    });
    expect(found).toEqual([]);
  });
});
