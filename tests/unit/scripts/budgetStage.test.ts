import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../..");

describe("test:budgets", () => {
  it("runs every test file that uses a performance budget", () => {
    const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    const filters = (scripts["test:budgets"] ?? "")
      .split(" ")
      .filter((a) => a.startsWith("tests/"));
    const budgeted = readdirSync(join(root, "tests"), { recursive: true, encoding: "utf8" })
      .map((file) => `tests/${file.replaceAll("\\", "/")}`)
      .filter((file) => /\.test\.tsx?$/.test(file))
      .filter((file) =>
        /from "[./]+helpers\/perfBudget"/.test(readFileSync(join(root, file), "utf8")),
      );

    expect(budgeted.length).toBeGreaterThan(0);
    expect(budgeted.filter((file) => !filters.some((path) => file.startsWith(path)))).toEqual([]);
  });
});
