/**
 * Wording action service (Batch 43, D13/D14).
 *
 * The author's replacement goes through the same preservation gates and the
 * same tracked-change path as any approved revision. There is no other write,
 * and no model is called here.
 */
import { reviewDomainFor, type AlignmentTarget } from "../../../analysis/semantic/contracts";
import { validatePreservation } from "../../../analysis/semantic/preservationValidator";
import {
  reviewSemanticSelection,
  type SemanticReviewEngineOptions,
} from "../../../analysis/semantic/semanticReviewEngine";
import {
  checkReplacement,
  type ReplacementMovement,
} from "../../../analysis/tone/checkReplacement";
import type { ToneIssue } from "../../../analysis/tone/contracts/issue";
import {
  SemanticStyleProfileSchema,
  type SemanticStyleProfile,
} from "../../../core/domain/SemanticStyleProfile";
import type { GovernanceProfile } from "../../../core/domain/GovernanceProfile";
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
  return { movement: checkReplacement(input), ...checkPlainReplacement(input) };
}

/** Used when there is no tone profile: the reference passage carries the tone. */
const NO_PROFILE = { id: "00000000-0000-4000-8000-000000000000", revision: 1 };
export const ALREADY_MATCHES = "No suggestion: the model would not change this passage.";

export interface AlignedRewriteRequest {
  readonly target: ReplacementTarget;
  /** What the rewrite should agree with. */
  readonly alignment: AlignmentTarget;
  readonly profile?: { id: string; revision: number; semantic: SemanticStyleProfile } | undefined;
  readonly registry: NonNullable<SemanticReviewEngineOptions["registry"]>;
  readonly stageTimeoutMs: number;
  readonly maxTokens: number;
  readonly signal?: AbortSignal | undefined;
}

export interface Suggestion {
  readonly text: string | null;
  readonly message: string | null;
}

function alignmentFor(issue: ToneIssue): AlignmentTarget {
  const [compared] = issue.comparisonEvidence;
  if (compared !== undefined) {
    return { kind: "passage", label: "Elsewhere in the document", text: compared.excerpt };
  }
  return {
    kind: "description",
    label: issue.comparedWith === "profile" ? "Your profile" : "The rest of the document",
    text: `Expected: ${issue.baseline.label}.`,
  };
}

export type SuggestionRequest = Omit<AlignedRewriteRequest, "alignment"> & {
  readonly issue: ToneIssue;
};

export function requestSuggestedRewrite(input: SuggestionRequest): Promise<Suggestion> {
  const { issue, ...rest } = input;
  return requestAlignedRewrite({ ...rest, alignment: alignmentFor(issue) });
}

/** Checks for a replacement that has no tone to move towards: facts only. */
export function checkPlainReplacement(input: {
  original: string;
  replacement: string;
}): Omit<ReplacementCheck, "movement"> {
  const preservation = validatePreservation(input.original, input.replacement);
  const hard = preservation.warnings.find((warning) => warning.tier === "hard");
  return {
    blocked: preservation.pass ? null : (hard?.message ?? preservation.summary),
    warnings: preservation.warnings
      .filter((warning) => warning.tier === "soft")
      .map((warning) => warning.message),
  };
}

/** Rung 4: ask for wording. The only model call on the ladder, and only on request. */
export async function requestAlignedRewrite(input: AlignedRewriteRequest): Promise<Suggestion> {
  const semantic = input.profile?.semantic ?? SemanticStyleProfileSchema.parse({});
  const { id, revision } = input.profile ?? NO_PROFILE;
  const result = await reviewSemanticSelection(
    {
      selectedText: input.target.original,
      selectionAnchor: input.target.scope.anchor,
      profile: { id, revision },
      semantic,
      includeRawText: true,
      domain: reviewDomainFor(semantic),
      alignmentTarget: input.alignment,
    },
    {
      includeRawText: true,
      registry: input.registry,
      stageTimeoutMs: input.stageTimeoutMs,
      maxTokens: input.maxTokens,
      ...(input.signal === undefined ? {} : { signal: input.signal }),
    },
  );
  if (!result.actionable || result.proposedRevision === undefined) {
    return { text: null, message: result.refusalReason ?? ALREADY_MATCHES };
  }
  return { text: result.proposedRevision, message: null };
}

export async function applyAuthorReplacement(input: {
  target: ReplacementTarget;
  replacement: string;
  /** "ai" when the wording started as a model suggestion. */
  source?: "ai" | "user";
  /** The policy in force; without it every protected paragraph stays protected. */
  governance?: GovernanceProfile | undefined;
}): Promise<ApplyOutcome> {
  const current = await readSelectionScope();
  const { anchor } = input.target.scope;
  if (current.status !== "ok" || current.scope.anchor.selectionHash !== anchor.selectionHash) {
    return { applied: false, refusal: PASSAGE_MOVED };
  }
  const result = await applyApprovedSemanticRevision({
    governance: input.governance,
    revision: {
      original: input.target.original,
      revised: input.replacement,
      anchor: current.scope.anchor,
      coversWholeParagraph: current.scope.coversWholeParagraph,
      rationale: REPLACEMENT_RATIONALE,
      actionable: true,
      source: input.source ?? "user",
    },
  });
  return { applied: result.verified, refusal: result.refusal };
}
