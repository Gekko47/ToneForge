/** Tag an issue with coverage categories from what it actually carries (D16). */
import type { XCoverageCategory } from "../contracts/coverageCategories";

interface Answer {
  readonly question: string;
  readonly holds: boolean;
}

export interface CoverageInput {
  readonly checkId: string;
  readonly outcome: string;
  readonly reason: string;
  readonly deterministicAnswers: readonly Answer[];
  readonly modelAnswers: readonly Answer[];
}

/**
 * Each question with the answer that shows a qualification. The resolver
 * answers these for most pairs, so the question alone would tag nearly all.
 */
const X6_ANSWERS: Readonly<Record<string, boolean>> = {
  "E-QUALIFIER-RECONCILES": false,
  "E-MODALITY-COMPATIBLE": false,
  "E-SCOPE-EXCEPTION": true,
};
const X6_REASONS = [
  "different-qualifiers",
  "different-scope",
  ...Object.keys(X6_ANSWERS).map((question) => `model-contradicts-proven:${question}`),
];

export function coverageCategoriesForIssue(input: CoverageInput): XCoverageCategory[] {
  const tokens = input.reason.split(",").map((token) => token.trim());
  const qualified =
    input.checkId === "C10" ||
    input.outcome === "D-QUALIFIED-POSITION" ||
    tokens.some((token) => X6_REASONS.includes(token)) ||
    [...input.deterministicAnswers, ...input.modelAnswers].some(
      (answer) => X6_ANSWERS[answer.question] === answer.holds,
    );
  return qualified ? ["X6"] : [];
}
