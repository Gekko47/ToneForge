import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const TASKPANE = join(__dirname, "..", "..", "..", "src", "taskpane");

const files = readdirSync(TASKPANE, { recursive: true, encoding: "utf8" }).filter((file) =>
  file.endsWith(".tsx"),
);

const withoutComments = (source: string): string =>
  source.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** A fixed sentence straight under a heading. A sentence that depends on state is not one. */
const HELPER = /<\/h[2-4]>\s*<p className=(?:"tf-sub"|\{shared\.\w+\})[^>]*>\s*(?!\{)[A-Z]/;

/** Empty states: the sentence is the content, because there is nothing else to show. */
const EMPTY_STATES = ["profile/ProtectionRows.tsx"];

describe("helper text (UX-W1)", () => {
  it("reads the pane's components", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(HELPER.test('<h2>Style</h2>\n<p className="tf-sub">These rules define it.</p>')).toBe(
      true,
    );
  });

  it("puts no explanation under a heading", () => {
    const found = files
      .map((file) => file.replace(/\\/g, "/"))
      .filter((file) => !EMPTY_STATES.includes(file))
      .filter((file) => HELPER.test(withoutComments(readFileSync(join(TASKPANE, file), "utf8"))));
    expect(found).toEqual([]);
  });

  it("uses no old name in the words on screen", () => {
    const OLD =
      /["`>][^"`<>{}\n]*\b(semantic (style|profile|review|analysis)|deterministic (style|comparison|engine)|decision (LLM|model)|general LLM|consistency review|adjudicat\w+|this host)\b[^"`<>{}\n]*["`<]/i;
    const found = readdirSync(TASKPANE, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) =>
        withoutComments(readFileSync(join(TASKPANE, file), "utf8"))
          .split("\n")
          .filter((line) => !/^\s*(import|\/\/|\*)|logger\.|new Error|\/\/ /.test(line))
          .filter((line) => OLD.test(line) && !/from "|import\(/.test(line))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(found).toEqual([]);
  });
});
