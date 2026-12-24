/**
 * Propose changing only the other statement's value to the one the author kept
 * (Batch 51). A proposal is text and a span; nothing here writes.
 */
import { z } from "zod";
import type { ConsistencyIssue } from "../contracts/report";
import { quotedValues } from "../verification/valueReparse";
import { locateValueSpan } from "./locateValueSpan";
import { renderValue, sameValueKind } from "./renderValue";

export const DEPENDANTS_NOTE =
  "Figures that depend on this value, such as totals, are not recalculated.";
export const NOT_VERIFIED = "This difference is not confirmed, so there is nothing to copy across.";
export const DIFFERENT_CONTEXT =
  "The statements may not describe the same subject, period, scenario or basis. Edit it in Word.";
export const NO_SINGLE_VALUE =
  "Each statement needs exactly one value of the same kind. Edit it in Word.";

export const ValueAlignmentProposalSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    range: z.object({ start: z.number().int().min(0), end: z.number().int().min(0) }),
    unit: z.string(),
    /** The sentence being changed, as quoted. */
    quote: z.string().min(1),
    originalText: z.string().min(1),
    replacementText: z.string().min(1),
    preview: z.string().min(1),
    dependantsNote: z.string().min(1),
  }),
  z.object({ ok: z.literal(false), reason: z.string().min(1) }),
]);
export type ValueAlignmentProposal = z.infer<typeof ValueAlignmentProposalSchema>;

const CONTEXT_CHECKS = ["Same subject", "Same period", "Same scenario", "Same basis"];

const refuse = (reason: string): ValueAlignmentProposal => ({ ok: false, reason });

export interface ValueAlignmentInput {
  readonly issue: ConsistencyIssue;
  /** The statement the author kept. */
  readonly keep: "left" | "right";
  readonly fullText: string;
}

export function valueAlignment({
  issue,
  keep,
  fullText,
}: ValueAlignmentInput): ValueAlignmentProposal {
  if (issue.verification === undefined || issue.verification.tier === "possible") {
    return refuse(NOT_VERIFIED);
  }
  const differs = issue.comparison?.checks.some(
    (check) => check.result === "failed" && CONTEXT_CHECKS.includes(check.label),
  );
  if (differs === true) return refuse(DIFFERENT_CONTEXT);
  const { evidence } = issue;
  const quote = keep === "left" ? evidence.right : evidence.left;
  const [chosen, ...moreChosen] = quotedValues(keep === "left" ? evidence.left : evidence.right);
  const [other, ...moreOther] = quotedValues(quote);
  if (
    chosen === undefined ||
    other === undefined ||
    moreChosen.length > 0 ||
    moreOther.length > 0 ||
    !sameValueKind(chosen, other)
  ) {
    return refuse(NO_SINGLE_VALUE);
  }
  const replacementText = renderValue(chosen, other);
  if (replacementText === other.raw) return refuse("The two statements already read the same.");
  const span = locateValueSpan(fullText, quote, other.raw);
  if (!span.ok) return refuse(span.reason);
  const section = keep === "left" ? evidence.sectionRight : evidence.sectionLeft;
  const where = section.trim().length > 0 ? ` (${section.trim()})` : "";
  return {
    ok: true,
    range: span.range,
    unit: other.unit,
    quote,
    originalText: other.raw,
    replacementText,
    preview: `${other.raw} → ${replacementText}${where}`,
    dependantsNote: DEPENDANTS_NOTE,
  };
}
