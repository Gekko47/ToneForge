/**
 * The review gate: a finding is matched to a planned change Apply can write,
 * or the pane says why there is no change to apply.
 *
 * **Why a gate and not a label.** A status field and persisted fingerprint were
 * inert — the status label was the only visible effect, and it carried the same
 * rule-versus-occurrence collision the ignore path had, so one click marked
 * every finding of that kind. The gate decides something: it either resolves a
 * real change for the review overlay, or it says in words why there is nothing
 * to apply.
 *
 * **One identity, used by both halves.** This module previously matched a change
 * with `change.findingId === finding.id`, while the retired reviewed-plan
 * matcher used its own review key. Those are different namespaces: the finding
 * the user clicks comes from the document observer's scan, and the plan comes
 * from the preview run, so the two issue separate uuids for the same problem.
 * The gate could never find its change and every review reported "the planner
 * proposes no correction". A verdict that cannot succeed carries no
 * information, so both halves now resolve through `reviewIdentity` — the same
 * occurrence key, derived identically from either run.
 *
 * **Why a finding may have no change.** Most findings are advisory and the
 * planner has no correction for them: a consistency contradiction has no
 * replacement sentence, and an AI deviation that could not be anchored in the
 * document cannot be rewritten safely. Queueing those would offer changes that
 * Apply would refuse, which is worse than not offering them — it teaches the
 * user that the plan overstates what the tool can do.
 *
 * Pure: no React, no Office, no storage. The caller owns persistence and
 * rendering, which is what makes the refusal reasons testable.
 */

import type { Change } from "../core/domain/Change";
import type { ChangePlan } from "../core/domain/ChangePlan";
import type { Finding } from "../core/domain/Finding";
import { reviewIdentity } from "./occurrenceIdentity";
import { detectConflicts } from "../changes/conflictDetector";

/**
 * Narrow a plan to a set of changes, keeping `conflicts` consistent with them.
 *
 * `conflicts` describes the changes *in the plan*, so a plan narrowed to a
 * subset must recompute it. The previewed plan carries the conflicts of the
 * whole document; forwarding those unchanged after narrowing made the apply gate
 * refuse a single, non-conflicting change with "Unresolved conflicts block
 * application." — a false refusal for the change actually being applied.
 *
 * Pure, so the invariant is testable without a Word host.
 */
export function narrowPlanToChanges(plan: ChangePlan, changes: readonly Change[]): ChangePlan {
  return { ...plan, changes: [...changes], conflicts: detectConflicts(changes) };
}

/**
 * Whether a change can be applied at all, and why not when it cannot.
 *
 * These are the conditions the reviewed-apply path enforces, checked here so a
 * finding is never offered as applicable when Apply would refuse it. A change
 * that is offered and then rejected at the Apply button is the failure this
 * avoids.
 */
export function changeRefusalReason(change: Change): string | null {
  if (change.precondition === undefined) {
    return "the change has no exact precondition, so ToneForge cannot prove the text it replaced";
  }
  if (change.approvalRequired === true && change.approvalState !== "approved") {
    return "the change still needs approval";
  }
  return null;
}

/**
 * Find the change a finding produced, if the plan carries one.
 *
 * Resolved through the occurrence identity rather than through `findingId`. The
 * id on a change names a finding from the run that planned it, and the finding in
 * front of the user comes from a different run, so an id match is not merely
 * fragile — it can never succeed across runs.
 *
 * `findings` must therefore be the run that built the plan. It is not optional
 * here: without it there is no way to know which change, if any, this finding
 * produced, and a change nobody can attribute is a change nobody reviewed.
 */
export function findChangeForFinding(
  finding: Finding,
  plan: ChangePlan | null,
  findings: readonly Finding[],
): { change: Change; refusal: string | null } | null {
  if (plan === null) return null;
  const identity = reviewIdentity(finding);
  // Two indexes, because the two sides of the comparison are keyed differently.
  // A change names its finding by **id**, and the finding in front of the user
  // was issued by a different run, so id-to-id is the wrong join. The id index
  // resolves the change to *its* finding; the identity index then decides
  // whether that finding is the one in front of us.
  const byId = new Map(findings.map((entry) => [entry.id, entry]));
  const change = plan.changes.find((candidate) => {
    if (candidate.findingId === undefined) return false;
    const owner = byId.get(candidate.findingId);
    return owner !== undefined && reviewIdentity(owner) === identity;
  });
  if (change === undefined) return null;
  return { change, refusal: changeRefusalReason(change) };
}

/**
 * The change that backs a finding on screen, when the plan carries one.
 *
 * The overlay's Accept and Accept-all need this. They used to match on
 * `change.findingId === finding.id`, which can never succeed: the finding comes
 * from the document observer's scan and the plan from the preview run, and the
 * two issue separate uuids for the same problem. Accept therefore found nothing
 * and returned silently — a live button that did nothing at all.
 *
 * Resolving through the occurrence identity is the fix, and it is the same
 * resolver `findChangeForFinding` uses, so the two cannot drift apart.
 *
 * Returns `null` when the plan has no change for this finding, and a refusal
 * when it has one that Apply would reject — the caller says which, in words.
 */
export function changeForFinding(
  finding: Finding,
  plan: ChangePlan | null,
  planFindings: readonly Finding[],
): { change: Change; refusal: string | null } | null {
  return findChangeForFinding(finding, plan, planFindings);
}

/**
 * The conditions that stop a finding's Accept button from running.
 *
 * Kept here, beside the other review decisions, because each one is a *gate* and
 * every gate in this product answers two questions: may this run, and if not, what
 * does the user do about it. The sentences live in one place so the page, the
 * overlay, and Troubleshooting cannot say three different things about the same
 * refusal.
 */
export interface AcceptGateInput {
  /** The last scan did not examine every scope the analysis asked for. */
  coverageIncomplete: boolean;
  /** Scope names the governance policy requires but the scan did not read. */
  remainingScopes: readonly string[];
  /** A change was just applied, and the findings list is being refreshed. */
  refreshingAfterApply: boolean;
}

/**
 * Why Accept is unavailable, in one sentence, or `null` when it is available.
 *
 * Ordered by what the user can act on. Coverage comes first because it is the
 * broadest fact and has the simplest remedy — re-scan. A required-but-unread
 * scope comes next, because the remedy is two-sided: read the scope, or stop
 * requiring it in the governance policy. The post-apply refresh is last because
 * it resolves by itself.
 *
 * The sentences are the visible explanation, not a tooltip. A disabled button
 * cannot be focused and a `title` is not reliably announced, so a reason carried
 * only there is a reason the user never sees.
 */
export function acceptBlockerReason(input: AcceptGateInput): string | null {
  if (input.coverageIncomplete) {
    return "Coverage is incomplete. Re-scan the document before applying changes.";
  }
  if (input.remainingScopes.length > 0) {
    return "Not all scopes are checked. Review again, or change Profile, Protection.";
  }
  if (input.refreshingAfterApply) {
    return "Refreshing findings for the change just applied…";
  }
  return null;
}
