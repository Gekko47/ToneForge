/** Value alignment action service (Batch 51, D13/D14). No model is called. */
import { locateValueSpan } from "../../../analysis/consistency/alignment/locateValueSpan";
import {
  valueAlignment,
  type ValueAlignmentProposal,
} from "../../../analysis/consistency/alignment/valueAlignment";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import type { GovernanceProfile } from "../../../core/domain/GovernanceProfile";
import { applyValueAlignment } from "../../../reformat/valueAlignmentApply";
import { getStructuredSnapshot } from "../../../word/documentReader";

export type { ValueAlignmentProposal };

/** Propose from the live document, so the preview describes what is there now. */
export async function proposeValueAlignment(
  issue: ConsistencyIssue,
  keep: "left" | "right",
): Promise<ValueAlignmentProposal> {
  const snapshot = await getStructuredSnapshot();
  const fullText = snapshot.analysisText ?? snapshot.fullText ?? "";
  return valueAlignment({ issue, keep, fullText });
}

export async function applyProposedValue(
  proposal: Extract<ValueAlignmentProposal, { ok: true }>,
  governance?: GovernanceProfile,
): Promise<{ applied: boolean; refusal: string | null }> {
  const snapshot = await getStructuredSnapshot();
  const fullText = snapshot.analysisText ?? snapshot.fullText ?? "";
  const span = locateValueSpan(fullText, proposal.quote, proposal.originalText);
  if (!span.ok) return { applied: false, refusal: span.reason };
  const result = await applyValueAlignment(proposal, governance);
  return { applied: result.verified, refusal: result.refusal };
}
