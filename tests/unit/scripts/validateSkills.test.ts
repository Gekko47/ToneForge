import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseFrontmatter, validateSkills } from "../../../scripts/validate-skills.mjs";

/**
 * The frontmatter parser is hand-rolled, so its failure mode is silent: a value
 * it cannot read becomes a short string rather than an error. These tests pin
 * the two shapes that actually occur in this repository.
 *
 * - a folded scalar (`>-`) must read its continuation lines, not the indicator;
 * - a plain single-line value must be unchanged.
 */

function skill(body: string): string {
  return `---\n${body}\n---\n\n# Body\n\n## When to use\n\nAlways.\n`;
}

describe("parseFrontmatter", () => {
  it("reads a folded block scalar as one value, not the indicator token", () => {
    const parsed = parseFrontmatter(
      skill(
        "name: ponytail\ndescription: >-\n  Apply lazy senior dev principles before any\n  coding task.",
      ),
      "test/SKILL.md",
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.data.description).toBe(
      "Apply lazy senior dev principles before any coding task.",
    );
    expect(parsed?.data.description).not.toBe(">-");
  });

  it("reads a literal block scalar as one value, not the indicator token", () => {
    const parsed = parseFrontmatter(
      skill("name: ponytail\ndescription: |\n  First line.\n  Second line."),
      "test/SKILL.md",
    );
    expect(parsed?.data.description).toBe("First line.\nSecond line.");
    expect(parsed?.data.description).not.toBe("|");
  });

  it("retains blank lines so they count toward the description length limit", () => {
    const filler = "a".repeat(1020);
    const parsed = parseFrontmatter(
      skill(`name: ponytail\ndescription: >-\n  ${filler}\n\n\n\n\n  b`),
      "test/SKILL.md",
    );
    const description = parsed?.data.description ?? "";
    expect(description).toContain("\n");
    expect(description.length).toBeGreaterThan(1024);
  });

  it("stops folding at the first line that is not indented", () => {
    const parsed = parseFrontmatter(
      skill("name: ponytail\ndescription: >-\n  Folded text.\nname: other\n  not part of it"),
      "test/SKILL.md",
    );
    expect(parsed?.data.description).toBe("Folded text.");
    expect(parsed?.data.name).toBe("other");
  });

  it("leaves a plain single-line value untouched", () => {
    const parsed = parseFrontmatter(
      skill(
        "name: toneforge-llm\ndescription: Work with the LLM layer. Use when adding providers.",
      ),
      "test/SKILL.md",
    );
    expect(parsed?.data.name).toBe("toneforge-llm");
    expect(parsed?.data.description).toBe("Work with the LLM layer. Use when adding providers.");
  });

  it("returns null and reports a failure when frontmatter is absent", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const parsed = parseFrontmatter("# No frontmatter here\n", "test/SKILL.md");
    expect(parsed).toBeNull();
    expect(error).toHaveBeenCalledWith(
      "FAIL: test/SKILL.md: missing YAML frontmatter (--- name/description ---)",
    );
    error.mockRestore();
  });
});

function validSkillContent(name: string): string {
  return `---\nname: ${name}\ndescription: A valid skill. Use when testing skill validation.\n---\n\n# ${name}\n\n## When to use\n\n${"Follow these instructions carefully. ".repeat(12)}\n\n## Referenced resources\n\nNone.\n`;
}

function writeSkill(root: string, name: string, content: string = validSkillContent(name)): void {
  mkdirSync(join(root, name), { recursive: true });
  writeFileSync(join(root, name, "SKILL.md"), content, "utf8");
}

function writeRule(root: string, name: string, content: string): void {
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, name), content, "utf8");
}

function withTempDir(run: (directory: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "toneforge-skills-"));
  try {
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function validationFixture(directory: string) {
  const clineSkills = join(directory, ".cline", "skills");
  const rooSkills = join(directory, ".roo", "skills");
  const clineRules = join(directory, ".cline", "rules");
  const rooRules = join(directory, ".roo", "rules");
  writeSkill(clineSkills, "ponytail");
  writeSkill(rooSkills, "ponytail");
  writeRule(clineRules, "rule.md", "Rule content.\n");
  writeRule(rooRules, "rule.md", "Rule content.\n");
  return {
    skillRoots: [
      { label: ".cline/skills", dir: clineSkills, expected: ["ponytail"] },
      { label: ".roo/skills", dir: rooSkills, expected: ["ponytail"] },
    ],
    ruleRoots: [
      { label: ".cline/rules", dir: clineRules },
      { label: ".roo/rules", dir: rooRules },
    ],
    repositoryRoot: directory,
  };
}

describe("validateSkills", () => {
  it("fails when the two skill roots have different content", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      withTempDir((directory) => {
        const fixture = validationFixture(directory);
        writeSkill(
          join(directory, ".roo", "skills"),
          "ponytail",
          `${validSkillContent("ponytail")}\nExtra line.\n`,
        );
        const failures = validateSkills(fixture);
        expect(failures).toBeGreaterThan(0);
        expect(error.mock.calls.flat().join(" ")).toContain("SKILL.md content differs: ponytail");
      });
    } finally {
      error.mockRestore();
      log.mockRestore();
    }
  });

  it("fails when a rule root is missing", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      withTempDir((directory) => {
        const fixture = validationFixture(directory);
        const failures = validateSkills({
          ...fixture,
          ruleRoots: [
            fixture.ruleRoots[0]!,
            { label: ".roo/rules", dir: join(directory, "missing-rules") },
          ],
        });
        expect(failures).toBeGreaterThan(0);
        expect(error.mock.calls.flat().join(" ")).toContain("rules directory missing: .roo/rules/");
      });
    } finally {
      error.mockRestore();
      log.mockRestore();
    }
  });

  it("fails when a rule root contains an empty rule file", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      withTempDir((directory) => {
        const fixture = validationFixture(directory);
        writeRule(join(directory, ".roo", "rules"), "empty.md", "   \n");
        const failures = validateSkills(fixture);
        expect(failures).toBeGreaterThan(0);
        expect(error.mock.calls.flat().join(" ")).toContain(
          "empty rule files under .roo/rules/: empty.md",
        );
      });
    } finally {
      error.mockRestore();
      log.mockRestore();
    }
  });
});
