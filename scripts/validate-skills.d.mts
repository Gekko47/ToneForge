/**
 * Type declarations for the agent-skill validator.
 */

export interface ParsedFrontmatter {
  data: Record<string, string>;
  content: string;
}

export interface SkillRoot {
  label: string;
  dir: string;
  expected: readonly string[];
}

export interface RuleRoot {
  label: string;
  dir: string;
}

export interface ValidateSkillsOptions {
  skillRoots?: readonly SkillRoot[];
  ruleRoots?: readonly RuleRoot[];
  repositoryRoot?: string;
}

export declare function parseFrontmatter(text: string, file: string): ParsedFrontmatter | null;

export declare function validateSkills(options?: ValidateSkillsOptions): number;
