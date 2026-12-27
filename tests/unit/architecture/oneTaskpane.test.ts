/**
 * One add-in, one page, one pane (ADR-0193).
 *
 * Assertions over the manifests, because nothing in TypeScript can see how many panes Word
 * believes the add-in has. Every arrangement with a second page or a `TaskpaneId` gave a
 * second, blank pane in a real Word.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const xml = readFileSync("manifest.xml", "utf8").replace(/<!--[\s\S]*?-->/g, "");
const json = JSON.parse(readFileSync("manifest.json", "utf8")) as {
  extensions: Array<{
    runtimes: Array<{
      lifetime: string;
      code: { page: string };
      actions: Array<{ id: string; type: string; view?: string }>;
    }>;
    contextMenus: Array<{ menus: Array<{ controls: Array<{ actionId: string }> }> }>;
  }>;
};
const extension = json.extensions[0]!;

/** Each control's id and body. */
const controls = [...xml.matchAll(/<Control\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/Control>/g)].map(
  (match) => ({ id: match[1]!, body: match[2]! }),
);
const functionNames = [...xml.matchAll(/<FunctionName>(\w+)<\/FunctionName>/g)].map(
  (match) => match[1]!,
);

describe("one task pane for the whole add-in", () => {
  it("runs the pane and the button functions in one page", () => {
    const pages = [
      ...xml.matchAll(/<(?:Runtime|FunctionFile|SourceLocation)\b[^>]*\bresid="([^"]+)"/g),
    ].map((match) => match[1]);
    expect(pages).toEqual(["Taskpane.Url", "Taskpane.Url", "Taskpane.Url"]);
    expect(xml).toMatch(/<Runtime\b[^>]*\blifetime="long"/);
    expect(xml).toContain('Name="SharedRuntime"');

    expect(extension.runtimes).toHaveLength(1);
    expect(extension.runtimes[0]).toMatchObject({ lifetime: "long" });
    expect(extension.runtimes[0]!.code.page).toMatch(/\/taskpane\.html$/);
  });

  it("names no pane, because a named pane is a second one", () => {
    expect(xml).not.toContain("TaskpaneId");
    expect(extension.runtimes[0]!.actions.filter(({ view }) => view !== undefined)).toEqual([]);
  });

  it("opens the pane from the Home tab, and runs a function from every other control", () => {
    const openers = controls.filter(({ body }) => body.includes('xsi:type="ShowTaskpane"'));
    expect(openers.map(({ id }) => id)).toEqual(["ToneForgeTaskpane"]);
    controls
      .filter(({ id }) => id !== "ToneForgeTaskpane")
      .forEach(({ id, body }) => expect(body, id).toContain('xsi:type="ExecuteFunction"'));
    expect(extension.contextMenus[0]!.menus[0]!.controls[0]!.actionId).toBe("ToneForgeSemantic");
  });

  it("offers every button at once: a page says what it lacks, a grey button cannot", () => {
    expect(xml).not.toContain("<Enabled>false</Enabled>");
    expect(JSON.stringify(json)).not.toContain('"enabled":false');
  });

  it("names a function that exists, for every control that runs one", () => {
    const handlers = readFileSync("src/commands/commandHandlers.ts", "utf8");
    expect(functionNames.length).toBeGreaterThan(0);
    functionNames.forEach((name) => expect(handlers).toContain(`export async function ${name}(`));
  });

  it("has the same functions in both manifests", () => {
    // Registered for an older ribbon that names them, and on no ribbon now (ADR-0192).
    const paneOnly = [
      "ToneForgeFindings",
      "ToneForgeReview",
      "ToneForgeGovernancePolicy",
      "ToneForgeTroubleshooting",
    ];
    const inJson = extension.runtimes[0]!.actions.filter(
      ({ id, type }) => type === "executeFunction" && !paneOnly.includes(id),
    ).map(({ id }) => id);
    expect(inJson.sort()).toEqual([...new Set(functionNames)].sort());
  });
});
