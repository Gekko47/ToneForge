/**
 * Shared workspace vocabulary (v2 §3.2).
 *
 * Every lens uses the same engine ids, item statuses and standard decision
 * wording so a reader learns one vocabulary for all three engines.
 */
import { z } from "zod";

export const ENGINE_IDS = ["style", "tone", "substance"] as const;
export const EngineIdSchema = z.enum(ENGINE_IDS);
export type EngineId = z.infer<typeof EngineIdSchema>;

export const ENGINE_LABELS: Readonly<Record<EngineId, string>> = {
  style: "Style",
  tone: "Tone",
  substance: "Substance",
};

export const ITEM_STATUSES = [
  "open",
  "fixed",
  "acknowledged",
  "notAnIssue",
  "deferred",
  "needsRecheck",
] as const;
export const ItemStatusSchema = z.enum(ITEM_STATUSES);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ITEM_STATUS_LABELS: Readonly<Record<ItemStatus, string>> = {
  open: "Open",
  fixed: "Fixed",
  acknowledged: "Acknowledged",
  notAnIssue: "Not an issue",
  deferred: "Deferred",
  needsRecheck: "Needs re-check",
};

/** The one decision vocabulary, in the order every lens shows it. */
export const STANDARD_DECISIONS = [
  "Fix",
  "Go to",
  "Acknowledge and skip",
  "Not an issue",
  "Next",
] as const;
export type StandardDecision = (typeof STANDARD_DECISIONS)[number];

/** Fixed, acknowledged and not-an-issue count as resolved for progress. */
export function isResolvedStatus(status: ItemStatus): boolean {
  return status === "fixed" || status === "acknowledged" || status === "notAnIssue";
}
