/**
 * Wording action service (Batch 43, D13/D14).
 *
 * The author's replacement goes through the same preservation gates and the
 * same tracked-change path as any approved revision. There is no other write,
 * and no model is called here.
 */
import { validatePreservation } from "../../../analysis/semantic/preservationValidator";
import {
  checkReplacement,
  type ReplacementMovement,
} from "../../../analysis/tone/checkReplacement";
import type { ToneIssue } from "../../../analysis/tone/contracts/issue";
import { applyApprovedSemanticRevision } from "../../../reformat/semanticApply";
import { readSelectionScope, type SelectionScope } from "../../../word/selectionScope";

export const REPLACEMENT_RATIONALE = "Author's replacement";
export const PASSAGE_MOVED = "Go to the passage again, then write your replacement.";

export interface ReplacementTarget {
  readonly original: string;
  readonly scope: SelectionScope;
}

export type TargetResult =
  { status: "ok"; target: ReplacementTarget } | { status: "unavailable"; reason: string };

export interface ReplacementCheck {
  readonly movement: ReplacementMovement;
  /** The first hard preservation failure; Apply stays off while it is set. */
  readonly blocked: string | null;
  /** Changes the author must confirm before Apply. */
  readonly warnings: readonly string[];
}

export interface ApplyOutcome {
  readonly applied: boolean;
  readonly refusal: string | null;
}

/** Read the selected passage; it must still be the passage the card is about. */
export async function readReplacementTarget(excerpt: string): Promise<TargetResult> {
  const result = await readSelectionScope();
  if (result.status === "unavailable") return { status: "unavailable", reason: result.reason };
  if (result.status !== "ok" || !result.scope.anchor.selectedText.includes(excerpt)) {
    return { status: "unavailable", reason: PASSAGE_MOVED };
  }
  return {
    status: "ok",
    target: { original: result.scope.anchor.selectedText, scope: result.scope },
  };
}

export function checkAuthorReplacement(input: {
  original: string;
  replacement: string;
  issue: ToneIssue;
}): ReplacementCheck {
  const preservation = validatePreservation(input.original, input.replacement);
  const hard = preservation.warnings.find((warning) => warning.tier === "hard");
  return {
    movement: checkReplacement(input),
    blocked: preservation.pass ? null : (hard?.message ?? preservation.summary),
    warnings: preservation.warnings
      .filter((warning) => warning.tier === "soft")
      .map((warning) => warning.message),
  };
}

export async function applyAuthorReplacement(input: {
  target: ReplacementTarget;
  replacement: string;
}): Promise<ApplyOutcome> {
  const current = await readSelectionScope();
  const { anchor } = input.target.scope;
  if (current.status !== "ok" || current.scope.anchor.selectionHash !== anchor.selectionHash) {
    return { applied: false, refusal: PASSAGE_MOVED };
  }
  const result = await applyApprovedSemanticRevision({
    revision: {
      original: input.target.original,
      revised: input.replacement,
      anchor: current.scope.anchor,
      coversWholeParagraph: current.scope.coversWholeParagraph,
      rationale: REPLACEMENT_RATIONALE,
      actionable: true,
      source: "user",
    },
  });
  return { applied: result.verified, refusal: result.refusal };
}
