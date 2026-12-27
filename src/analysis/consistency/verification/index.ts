/**
 * Run the gates over surfaced issues and record how each was verified
 * (Batch 48 / ADR-0164). No issue is upgraded by a gate, and none is added.
 */
import { CONSISTENCY_CONFIRMATION_CAP } from "../constants";
import type { ConsistencyIssue, ConsistencyVerification } from "../contracts";
import { confirmationPass, type Confirmation, type ConfirmationContext } from "./confirmationPass";
import { evidenceGate } from "./evidenceGate";
import { valuesAgreeOnReparse } from "./valueReparse";

export { evidenceGate } from "./evidenceGate";
export { quotedValues, valuesAgreeOnReparse } from "./valueReparse";
export { confirmationPass, confirmationPrompt } from "./confirmationPass";
export type { AdjudicatorIdentity, ConfirmationContext } from "./confirmationPass";

export interface VerificationCounters {
  unverifiedEvidence: number;
  valueReparseOverrides: number;
  confirmationUnavailable: number;
  confirmationDisagreed: number;
  confirmationUnclear: number;
  confirmationCapped: number;
  confirmationCorroborated: number;
}

export const emptyVerificationCounters = (): VerificationCounters => ({
  unverifiedEvidence: 0,
  valueReparseOverrides: 0,
  confirmationUnavailable: 0,
  confirmationDisagreed: 0,
  confirmationUnclear: 0,
  confirmationCapped: 0,
  confirmationCorroborated: 0,
});

const COUNTER: Readonly<Record<Confirmation, keyof VerificationCounters>> = {
  corroborated: "confirmationCorroborated",
  disagreed: "confirmationDisagreed",
  unclear: "confirmationUnclear",
  unavailable: "confirmationUnavailable",
};

const GRADES: Readonly<Record<ConsistencyVerification["tier"], ConsistencyVerification>> = {
  direct: { tier: "direct", confidence: "high", label: "found by direct comparison" },
  second_model: { tier: "second_model", confidence: "high", label: "confirmed by a second model" },
  possible: { tier: "possible", confidence: "low", label: "not confirmed" },
};

/** Why a finding a second model was asked about is not confirmed. */
const UNCONFIRMED: Readonly<Partial<Record<Confirmation, string>>> = {
  disagreed: "not confirmed: a second model disagreed",
  unclear: "not confirmed: a second model could not tell",
};

export interface VerificationContext extends ConfirmationContext {
  readonly document: string;
  /** Judged by the general model already, which cannot then confirm its own answer. */
  readonly generalJudged?: ReadonlySet<ConsistencyIssue> | undefined;
}

export async function verifyIssues(
  issues: readonly ConsistencyIssue[],
  context: VerificationContext,
): Promise<{ issues: ConsistencyIssue[]; counters: VerificationCounters }> {
  const counters = emptyVerificationCounters();
  const verified: ConsistencyIssue[] = [];
  let confirmations = 0;
  for (const issue of issues) {
    const evidence = evidenceGate(issue, context.document);
    if (evidence === "missing") {
      counters.unverifiedEvidence += 1;
      continue;
    }
    let grade = GRADES.possible;
    const modelJudged =
      issue.whyConfidence?.some((row) => row.provenance === "system_one") === true;
    if (valuesAgreeOnReparse(issue.checkId, issue.evidence.left, issue.evidence.right)) {
      counters.valueReparseOverrides += 1;
    } else if (evidence === "ambiguous") {
      // Shown, but as unconfirmed: the counter is for withheld issues only.
    } else if (!modelJudged) {
      grade = GRADES.direct;
    } else if (context.generalJudged?.has(issue) === true) {
      counters.confirmationUnavailable += 1;
    } else if (confirmations >= CONSISTENCY_CONFIRMATION_CAP) {
      counters.confirmationCapped += 1;
    } else {
      const { outcome, calls } = await confirmationPass(
        issue,
        context,
        CONSISTENCY_CONFIRMATION_CAP - confirmations,
      );
      confirmations += calls;
      counters[COUNTER[outcome]] += 1;
      if (outcome === "corroborated") grade = GRADES.second_model;
      else grade = { ...GRADES.possible, label: UNCONFIRMED[outcome] ?? GRADES.possible.label };
    }
    verified.push({ ...issue, verification: grade });
  }
  return { issues: verified, counters };
}
