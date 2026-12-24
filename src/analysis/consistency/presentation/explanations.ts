/**
 * Plain wording for findings (Batch 49). No internal codes, and never a claim
 * that either side is the wrong or the right one.
 */
import type { ConsistencyCheckId } from "../contracts/checkIds";
import type { VerdictClass } from "../contracts/comparison";

const SUBJECT: Readonly<Record<ConsistencyCheckId, string>> = {
  C1: "what something is called",
  C2: "a figure",
  C3: "a date",
  C4: "a description of the same thing",
  C5: "what a term means",
  C6: "a measurement",
  C7: "a status",
  C8: "what a cited source says",
  C9: "what a section says it covers",
  C10: "a general statement and an exception to it",
};

export function headlineFor(
  checkId: ConsistencyCheckId,
  verdict: VerdictClass,
  majority: number,
): string {
  const about = SUBJECT[checkId];
  if (verdict === "differs") {
    return `This passage differs about ${about}; ${majority} other places state it the same way.`;
  }
  if (verdict === "possible") return `Two statements may disagree about ${about}.`;
  return `Two statements disagree about ${about}.`;
}

export const NEXT_STEPS: Readonly<Record<VerdictClass, string>> = {
  conflict:
    "ToneForge cannot tell from the report which is right. Check the source for each, then decide.",
  differs: "Check whether this statement is the one in error.",
  possible: "Read both passages in context to see whether they really disagree.",
  explained: "No action is needed unless the explanation does not hold.",
};

export const DECISION_QUESTION = "Which statement should the report keep?";

export function confidenceSentence(label: string | undefined): string {
  return label === undefined ? "This has not been checked further." : `This was ${label}.`;
}

/** Why a difference was considered and not raised, keyed by engine outcome. */
export const EXPLAINED_REASONS: Readonly<Record<string, string>> = {
  "D-DIFFERENT-SCOPE": "The statements cover different scope.",
  "D-DIFFERENT-SCENARIO": "The statements describe different scenarios.",
  "D-DIFFERENT-BASIS": "The statements use different bases.",
  "D-DIFFERENT-PERIOD": "The statements refer to different periods.",
  "D-DIFFERENT-ATTRIBUTION": "The statements are attributed to different people.",
  "D-DIFFERENT-PROGRAMME-BASIS": "The statements rest on different programmes.",
  "D-DIFFERENT-VALUATION-BASIS": "The statements value on different bases.",
  "D-DIFFERENT-MEASUREMENT-BASIS": "The statements measure in different ways.",
  "D-UPDATED-POSITION": "A later statement updates the earlier one.",
  "D-QUALIFIED-POSITION": "A qualification accounts for the difference.",
  "D-FORECAST-VS-ACTUAL": "One statement is a forecast and the other records what happened.",
};
