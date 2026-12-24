/**
 * X1-X8 coverage, measured end to end with scripted extraction and a scripted
 * model that answers each question as a faithful reader would. It shows what
 * the engine can reach, not how accurate a live model is.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../src/ai/providers/LlmProvider";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import { runConsistencyReview } from "../../../../src/analysis/consistency/indexedEngine";
import type { ExpertCase, ExpertCategory } from "../../../fixtures/consistencyExpert/kit";
import { X1 } from "../../../fixtures/consistencyExpert/x1";
import { X2 } from "../../../fixtures/consistencyExpert/x2";
import { X3 } from "../../../fixtures/consistencyExpert/x3";
import { X4 } from "../../../fixtures/consistencyExpert/x4";
import { X5 } from "../../../fixtures/consistencyExpert/x5";
import { X6 } from "../../../fixtures/consistencyExpert/x6";
import { X7 } from "../../../fixtures/consistencyExpert/x7";
import { X8 } from "../../../fixtures/consistencyExpert/x8";

/**
 * Each document has one section, so C9-0001 is the question about the section
 * as a whole. These documents have a neutral heading that promises nothing, and
 * the script answers it so; later C9 ordinals are pairs the claims link.
 */
const CHECKS = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"];

const CATEGORIES: readonly ExpertCategory[] = [X1, X2, X3, X4, X5, X6, X7, X8];

function faithfulModel(conflicting: boolean): LlmProvider {
  return {
    name: "scripted",
    complete: async (request) => {
      const questions = [...request.prompt.matchAll(/^Question (\S+) \((binary|choice)\):/gm)];
      const answers = questions.map((match) => {
        const id = match[1] ?? "";
        const question = id.slice(id.indexOf(":") + 1);
        if (id.startsWith("C9-0001:") && match[2] === "choice") {
          return { questionId: id, answer: "fulfils", confidence: 0.95, reasoning: "scripted" };
        }
        const answer =
          match[2] === "choice"
            ? conflicting
              ? "contradicts"
              : question === "E-SECTION-FULFILS-PROMISE"
                ? "fulfils"
                : "supports"
            : /INCOMPATIBLE|EXCLUSIVE|CONFLICT|EXCEPTION/.test(question)
              ? conflicting
              : question === "E-QUALIFIER-RECONCILES"
                ? !conflicting
                : true;
        return { questionId: id, answer, confidence: 0.95, reasoning: "scripted" };
      });
      return { text: JSON.stringify(answers), model: "scripted" };
    },
  };
}

async function issuesFor(item: ExpertCase) {
  const claims = item.statements.map((entry, index) => ({
    ...entry.claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: entry.text },
  }));
  const report = await runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      checks: CHECKS,
      document: {
        revision: "x",
        text: `## Report\n\n${item.statements.map((entry) => entry.text).join("\n\n")}`,
        sections: ["Report"],
      },
    },
    {
      provider: new MockAdapter({ responses: { Report: JSON.stringify({ claims }) } }),
      decisionProvider: faithfulModel(item.inconsistent),
    },
  );
  expect(report.coverage.quarantinedClaims).toBe(0);
  return report.issues;
}

function statusOf(raised: readonly boolean[]) {
  if (raised.every(Boolean)) return "supported";
  return raised.some(Boolean) ? "partial" : "gap";
}

describe("expert-report coverage", () => {
  it.each(CATEGORIES)("$id is $status", async (category) => {
    const raised: boolean[] = [];
    const seen: string[] = [];
    for (const item of category.cases) {
      if (item.statements.length === 0) continue;
      const issues = await issuesFor(item);
      seen.push(`${item.name}: ${issues.map((issue) => issue.checkId).join(",") || "-"}`);
      if (item.inconsistent) raised.push(issues.length > 0);
      else expect(issues, item.name).toEqual([]);
    }

    expect(statusOf(raised), seen.join("\n")).toBe(category.status);
  });

  it("agrees with the statuses in the coverage matrix", () => {
    const matrix = readFileSync(
      resolve(process.cwd(), "docs/three-engine-coverage-matrix.md"),
      "utf8",
    );
    for (const category of CATEGORIES) {
      expect(matrix).toMatch(new RegExp(`\\| ${category.id}\\b[^\\n]*?\\| \`${category.status}\``));
    }
  });
});
