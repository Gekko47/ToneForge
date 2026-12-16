/**
 * Hard gates (R4, original §24).
 *
 * Two sets of gates:
 * - Before System One: terminate proven non-comparability and proven
 *   non-conflict, avoiding model calls entirely.
 * - After System One: apply completed E-answers and enforce that
 *   the model's answers do not contradict proven facts.
 *
 * These gates are the "prove everything provable before any
 * decision call" and "never let the model override proven facts"
 * rules.
 */

import type { NormalisedClaim } from "../normalisation";
import type { ConsistencyCheckId } from "../contracts";
import type { ClaimPairDiff } from "./claimPairDiff";
import { evaluationProfile } from "./evaluationProfiles";
import { runComparabilityGates } from "./deterministicEvaluationResolver";

/** Result of running the pre-model hard gates. */
export interface PreModelGateResult {
  /** Whether the candidate should proceed to the model. */
  readonly proceedToModel: boolean;
  /** If not proceeding, the final state. */
  readonly state: "consistent" | "not_comparable" | null;
  /** Reason codes for the gate decision. */
  readonly reasonCodes: readonly string[];
}

/** Result of running the post-model hard gates. */
export interface PostModelGateResult {
  /** Whether the model's answers are accepted. */
  readonly accept: boolean;
  /** If rejected, the override state. */
  readonly overrideState: "consistent" | "conflict" | "not_comparable" | null;
  /** Reason codes for the gate decision. */
  readonly reasonCodes: readonly string[];
}

/**
 * Run the pre-model hard gates for a candidate.
 *
 * These are the "Before System One" gates from §24. They
 * terminate proven non-comparability and proven non-conflict
 * before any model call.
 */
export function runPreModelGates(
  claims: readonly NormalisedClaim[],
  checkId: ConsistencyCheckId,
  diff: ClaimPairDiff,
): PreModelGateResult {
  // One gate implementation: the deterministic resolver owns comparability gates.
  const gateResult = runComparabilityGates(claims, checkId, diff);
  if (gateResult !== null) {
    return {
      proceedToModel: false,
      state: gateResult.state,
      reasonCodes: gateResult.reasonCodes,
    };
  }
  return { proceedToModel: true, state: null, reasonCodes: [] };
}

/**
 * Run the post-model hard gates for a candidate.
 *
 * These are the "After System One" gates from §24. They
 * apply completed E-answers and enforce that the model's
 * answers do not contradict proven facts.
 */
export function runPostModelGates(
  _claims: readonly NormalisedClaim[],
  checkId: ConsistencyCheckId,
  modelAnswers: readonly { question: string; holds: boolean; reason: string }[],
  deterministicAnswers: readonly { question: string; holds: boolean; reason: string }[],
): PostModelGateResult {
  const reasonCodes: string[] = [];

  // Gate: model must not contradict a proven fact
  for (const det of deterministicAnswers) {
    const model = modelAnswers.find((m) => m.question === det.question);
    if (model !== undefined && model.holds !== det.holds) {
      // Model contradicts a proven fact — reject the model's answer
      // If the proven fact holds (e.g., values ARE incompatible), override is conflict.
      // If the proven fact doesn't hold (e.g., values are equivalent), override is consistent.
      reasonCodes.push(`model-contradicts-proven:${det.question}`);
      return {
        accept: false,
        overrideState: det.holds ? "conflict" : "consistent",
        reasonCodes,
      };
    }
  }

  // Gate: if all relevant E-questions are answered and no conflict, consistent
  const profile = evaluationProfile(checkId);
  const allRelevantAnswered = profile.relevantEQuestions.every(
    (q) =>
      modelAnswers.some((m) => m.question === q) ||
      deterministicAnswers.some((d) => d.question === q),
  );

  if (allRelevantAnswered) {
    const anyConflict =
      modelAnswers.some((m) => m.holds && isConflictQuestion(m.question)) ||
      deterministicAnswers.some((d) => d.holds && isConflictQuestion(d.question));
    if (!anyConflict) {
      return {
        accept: true,
        overrideState: "consistent",
        reasonCodes: ["all-questions-answered-no-conflict"],
      };
    }
  }

  return { accept: true, overrideState: null, reasonCodes: [] };
}

/** Whether an E-question represents a conflict when it holds. */
function isConflictQuestion(question: string): boolean {
  return [
    "E-VALUE-INCOMPATIBLE",
    "E-STATUS-MUTUALLY-EXCLUSIVE",
    "E-DEFINITION-INCOMPATIBLE",
    "E-CRITICALITY-INCOMPATIBLE",
    "E-SUBSTANTIVE-CONFLICT",
    "E-REFERENCE-SUPPORTS-CLAIM",
    "E-SECTION-FULFILS-PROMISE",
    "E-SCOPE-EXCEPTION",
  ].includes(question);
}
