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
  const claudeSkills = join(directory, ".claude", "skills");
  const rooSkills = join(directory, ".roo", "skills");
  const claudeRules = join(directory, ".claude", "rules");
  const rooRules = join(directory, ".roo", "rules");
  writeSkill(claudeSkills, "ponytail");
  writeSkill(rooSkills, "ponytail");
  writeRule(claudeRules, "rule.md", "Rule content.\n");
  writeRule(rooRules, "rule.md", "Rule content.\n");
  return {
    skillRoots: [
      { label: ".claude/skills", dir: claudeSkills, expected: ["ponytail"] },
      { label: ".roo/skills", dir: rooSkills, expected: ["ponytail"] },
    ],
    mirrors: [{ source: claudeSkills, copy: rooSkills }],
    ruleRoots: [
      { label: ".claude/rules", dir: claudeRules },
      { label: ".roo/rules", dir: rooRules },
    ],
    repositoryRoot: directory,
  };
}

describe("validateSkills", () => {
  function failuresWithClaudeSkill(content: string): string {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    withTempDir((directory) => {
      const fixture = validationFixture(directory);
      writeSkill(join(directory, ".claude", "skills"), "ponytail", content);
      validateSkills(fixture);
    });
    return error.mock.calls.flat().join(" ");
  }

  it("fails when the Roo copy differs from its source", () => {
    const content = validSkillContent("ponytail").replace("## When to use", "## Steps");
    expect(failuresWithClaudeSkill(content)).toContain(
      ".roo/skills/ponytail/SKILL.md differs from .claude/skills/ponytail/SKILL.md",
    );
  });

  it("fails when the copy holds a file its source does not", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    withTempDir((directory) => {
      const fixture = validationFixture(directory);
      writeRule(join(directory, ".roo", "skills", "ponytail"), "extra.md", "Stale.\n");
      validateSkills(fixture);
    });
    expect(error.mock.calls.flat().join(" ")).toContain(
      ".roo/skills/ponytail/extra.md has no source",
    );
  });

  it("fails when a skill outgrows its size limit", () => {
    const content = `${validSkillContent("ponytail")}${"x".repeat(10_000)}\n`;
    expect(failuresWithClaudeSkill(content)).toContain("exceeds 10000");
  });

  it("fails when a description does not say when to use the skill", () => {
    const content = validSkillContent("ponytail").replace("Use when testing", "For testing");
    expect(failuresWithClaudeSkill(content)).toContain("description should state when to use");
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
