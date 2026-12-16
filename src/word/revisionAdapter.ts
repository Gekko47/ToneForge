/**
 * Sole mutation path: ChangePlan -> Word revisions.
 * Rules and UI never call Office directly; they go through this adapter.
 *
 * BLOCKED: Stage 18 is gated on Stage 01 PASS (probeWordCapabilities must
 * return supportsRevisions: true or document the limitation). Until that
 * gate closes, applyChangePlan() refuses to mutate and reports applied: false
 * for every change. This prevents silent success on unproven revision behavior.
 */

import { runInWord, toWordRangeBounds } from "../shared/office/officeHelpers";
import { ChangePlanSchema, type ChangePlan } from "../core/domain/ChangePlan";
import { type Change, type ChangeRange } from "../core/domain/Change";
import { matchesChangePrecondition, validateChangePreconditions } from "../changes/preconditions";
import { assessRevisionOverlap, type RevisionOverlap } from "../changes/revisionOverlap";
import { readTrackedRevisions } from "./revisionInspection";
import { buildTrackedRevisionOoxml } from "./revisionOoxml";
import { TONE_FORGE_REVISION_AUTHOR, type TrackedRevision } from "../core/domain/TrackedRevision";
import { describeError, logger } from "../shared/utils/logger";
import {
  alignReviewedToRaw,
  locateInRawView,
  reviewedToRawOffset,
  stripParagraphMark,
} from "../shared/utils/text";
import { type BodyTextViews, readBodyTextViews } from "./documentReader";
import { type WordCapabilities } from "./capabilityProbe";
import { isProtectedNode } from "../rules/protection";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";

/** Set to true only after the Stage 01 probe passes in Word. */
export let STAGE_01_PASSED = false;
let STAGE_01_CAPABILITIES: WordCapabilities | undefined;

export function setStage01Passed(passed: boolean, capabilities?: WordCapabilities): void {
  if (passed && capabilities === undefined) {
    throw new Error("setStage01Passed(true) requires a verified WordCapabilities snapshot");
  }
  STAGE_01_PASSED = passed;
  STAGE_01_CAPABILITIES = passed ? capabilities : undefined;
}

export type RequiredChangeCapability = keyof Pick<
  WordCapabilities,
  | "supportsInsertText"
  | "supportsReplaceText"
  | "supportsInsertBreak"
  | "supportsStyles"
  | "supportsParagraphFormat"
  | "supportsCharacterFormat"
  | "supportsResetCharacterFormatting"
  | "supportsListLevel"
  | "supportsRangedReplacement"
  | "supportsParagraphResolution"
>;

/**
 * Every capability a change requires, from its type, range unit and payload.
 *
 * Preparation and the adapter's own preflight both read this one mapping, so a
 * plan cannot be armed by checking only the type while failing mid-apply on the
 * range unit or a payload sub-operation.
 */
export function getRequiredChangeCapabilities(change: Change): RequiredChangeCapability[] {
  const required: RequiredChangeCapability[] = [];
  switch (change.type) {
    case "insertText":
      required.push("supportsInsertText");
      break;
    case "replaceText":
    case "deleteRange":
      required.push("supportsReplaceText");
      break;
    case "insertBreak":
      required.push("supportsInsertBreak");
      break;
    case "applyStyle":
      required.push("supportsStyles");
      break;
    case "setParagraphFormat":
      required.push("supportsParagraphFormat");
      if ((change.payload as { listLevel?: unknown }).listLevel !== undefined) {
        required.push("supportsListLevel");
      }
      break;
    case "setCharacterFormat":
      required.push("supportsCharacterFormat");
      break;
    case "resetCharacterFormatting":
      required.push("supportsResetCharacterFormatting");
      break;
    case "setListLevel":
      required.push("supportsListLevel");
      break;
  }
  if (change.range.unit === "paragraph") {
    required.push("supportsParagraphResolution");
  } else if (change.range.unit !== "section") {
    required.push("supportsRangedReplacement");
  }
  return required;
}

/**
 * Why a change's range unit cannot be resolved by the Word adapter, if it cannot.
 *
 * Both preparation and the adapter's own preflight call this, so an unsupported
 * range is refused before the adapter is armed or any earlier change is written.
 */
export function getUnsupportedRangeReason(change: Change): string | undefined {
  if (change.range.unit === "section") {
    return `Section-unit range is not supported by the Word adapter (change ${change.id})`;
  }
  if (change.range.unit === "paragraph" && change.range.end !== change.range.start + 1) {
    return `Multi-paragraph range [${change.range.start}, ${change.range.end}] is not supported; planning must create one change per paragraph (change ${change.id})`;
  }
  return undefined;
}

export interface UnsupportedChange {
  changeId: string;
  missing: RequiredChangeCapability[];
}

export function getUnsupportedChanges(
  changes: readonly Change[],
  capabilities: WordCapabilities,
): UnsupportedChange[] {
  return changes.flatMap((change) => {
    const missing = getRequiredChangeCapabilities(change).filter(
      (capability) => capabilities[capability] !== true,
    );
    return missing.length === 0 ? [] : [{ changeId: change.id, missing }];
  });
}

function requireVerifiedCapability(
  changeId: string,
  capability: RequiredChangeCapability,
  changeLabel: string,
): void {
  if (STAGE_01_CAPABILITIES === undefined) {
    throw new Error(
      `${changeLabel} requires a verified Stage 01 capability snapshot (change ${changeId})`,
    );
  }
  if (STAGE_01_CAPABILITIES[capability] !== true) {
    throw new Error(
      `${changeLabel} is not supported by the verified Stage 01 host (change ${changeId})`,
    );
  }
}

function orderChanges(changes: readonly Change[]): Change[] {
  const byId = new Map(changes.map((change) => [change.id, change]));
  const remaining = [...changes];
  const ordered: Change[] = [];
  const applied = new Set<string>();
  while (remaining.length > 0) {
    const ready = remaining
      .filter((change) =>
        (change.dependsOn ?? []).every(
          (dependency) => applied.has(dependency) || !byId.has(dependency),
        ),
      )
      .sort(
        (left, right) => right.range.start - left.range.start || right.range.end - left.range.end,
      );
    const next = ready[0];
    if (!next) {
      throw new Error("ChangePlan has a cyclic dependency; cannot order changes for apply");
    }
    ordered.push(next);
    applied.add(next.id);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return ordered;
}

function preservationLiterals(text: string): string[] {
  const matches =
    text.match(/(?:https?:\/\/\S+|\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:\.\d+)?%?\b|\b[A-Z]{2,}\b)/g) ?? [];
  return Array.from(new Set(matches));
}

export interface RevisionResult {
  changeId: string;
  applied: boolean;
  error?: string;
}

/**
 * Apply a ChangePlan to the live Word document.
 * Each change is attempted independently; failures are collected, never fatal.
 *
 * Before any mutation, the caller must provide the current live document hash.
 * It is compared against the ChangePlan's recorded docHash. A missing or
 * differing hash refuses application and prevents silent corruption when the
 * document has changed since the plan was created.
 *
 * Changes are applied from the end of the original document toward the start.
 * This preserves the planner's original offsets for non-overlapping changes as
 * earlier text is inserted or deleted. Conflicting plans are refused by
 * default (Stage 22 safety gate); the caller may pass allowConflicts: true
 * only after explicitly reviewing the conflict list on the plan.
 */
export async function applyChangePlan(
  plan: ChangePlan,
  currentDocHash: string,
  allowConflicts = false,
  nodes?: readonly DocumentNode[],
  currentGovernancePolicyRevision?: number,
  policy?: GovernanceProfile,
): Promise<RevisionResult[]> {
  const results: RevisionResult[] = [];
  const parsedPlan = ChangePlanSchema.safeParse(plan);
  if (!parsedPlan.success) {
    const message = `ChangePlan schema is incompatible: ${parsedPlan.error.issues.map((issue) => issue.message).join("; ")}`;
    return plan.changes.map((change) => ({ changeId: change.id, applied: false, error: message }));
  }
  const problems = validatePlanBeforeApply(
    parsedPlan.data,
    allowConflicts,
    nodes,
    currentGovernancePolicyRevision,
    policy,
  );

  if (!currentDocHash || currentDocHash.trim().length === 0) {
    problems.push("currentDocHash is required");
  }

  if (problems.length > 0) {
    const category: RefusalCategory = plan.stale
      ? "stale_complete_identity"
      : (plan.conflicts ?? []).length > 0
        ? "conflict"
        : plan.changes.some(
              (change) => change.approvalRequired && change.approvalState !== "approved",
            )
          ? "approval_required"
          : "local_precondition_failed";
    logger.warn("ChangePlan validation failed", {
      planId: plan.id,
      problems,
      refusalCategory: category,
      governancePolicyRevision: plan.governancePolicyRevision,
      verificationResult: "refused",
    });
    for (const change of plan.changes) {
      results.push({
        changeId: change.id,
        applied: false,
        error: `Plan validation failed: ${problems.join("; ")}`,
      });
    }
    return results;
  }

  if (!STAGE_01_PASSED) {
    logger.warn("Stage 01 gate not passed; refusing to apply ChangePlan", {
      planId: plan.id,
    });
    for (const change of plan.changes) {
      results.push({
        changeId: change.id,
        applied: false,
        error: "Stage 01 Office.js capability probe has not passed; mutation blocked",
      });
    }
    return results;
  }

  if (STAGE_01_CAPABILITIES !== undefined) {
    const unsupportedChanges = getUnsupportedChanges(plan.changes, STAGE_01_CAPABILITIES);
    if (unsupportedChanges.length > 0) {
      logger.warn("Unsupported change capabilities; refusing the entire plan", {
        planId: plan.id,
        changeIds: unsupportedChanges.map((item) => item.changeId),
        refusalCategory: "unsupported_capability",
        verificationResult: "refused",
      });
      const unsupportedById = new Map(
        unsupportedChanges.map((item) => [item.changeId, item.missing]),
      );
      for (const change of plan.changes) {
        const missing = unsupportedById.get(change.id);
        results.push({
          changeId: change.id,
          applied: false,
          error: missing
            ? `Change ${change.id} is not supported by the verified host; missing capabilities: ${missing.join(", ")}`
            : "Plan refused because another change is not supported by the verified host",
        });
      }
      return results;
    }
  }

  if (currentDocHash !== plan.docHash) {
    logger.warn("Document hash mismatch; refusing to apply ChangePlan", {
      planId: plan.id,
      expected: plan.docHash,
      actual: currentDocHash,
      refusalCategory: "stale_complete_identity",
      governancePolicyRevision: plan.governancePolicyRevision,
      verificationResult: "refused",
    });
    for (const change of plan.changes) {
      results.push({
        changeId: change.id,
        applied: false,
        error: `Document hash mismatch: expected ${plan.docHash}, got ${currentDocHash}`,
      });
    }
    return results;
  }

  if (STAGE_01_CAPABILITIES?.supportsTrackedChangeInspection !== true) {
    for (const change of plan.changes) {
      results.push({
        changeId: change.id,
        applied: false,
        error:
          "Tracked change inspection is not supported by this host; cannot verify revision overlap",
      });
    }
    return results;
  }

  const orderedChanges = orderChanges(plan.changes);

  /*
   * The two body-text views, read once and reused by every relocation below.
   * The accept-all view (`getReviewedText("Current")`) is the ground truth
   * for where a reviewed offset sits in the raw view; aligning them maps the
   * offset without depending on `getTrackedChanges`, which the host does not
   * populate for ToneForge's OOXML-authored revisions.
   */
  const views = await runInWord((context) => readBodyTextViews(context));

  /*
   * The tracked deleted ranges, read once with the revisions and reused by the
   * relocation below. A deleted occurrence is not live text, so relocating a
   * change onto one would rewrite something the user cannot see.
   */
  let deletedRanges: Array<{ start: number; end: number }> = [];

  // Revision-overlap preflight: inspect tracked changes and refuse the whole
  // plan if any change overlaps a foreign or unknown revision.
  if (STAGE_01_CAPABILITIES !== undefined) {
    let revisions: readonly TrackedRevision[] = [];
    try {
      const readResult = await readTrackedRevisions();
      if (readResult.supported) {
        revisions = readResult.revisions;
        deletedRanges = revisions
          .filter((revision) => revision.type === "Deleted" && revision.range !== null)
          .map((revision) => ({ start: revision.range!.start, end: revision.range!.end }));
      } else {
        for (const change of plan.changes) {
          results.push({
            changeId: change.id,
            applied: false,
            error:
              "Tracked change inspection is not supported by this host; cannot verify revision overlap",
          });
        }
        return results;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      for (const change of plan.changes) {
        results.push({
          changeId: change.id,
          applied: false,
          error: `Revision inspection failed: ${message}`,
        });
      }
      return results;
    }

    const overlapFailures: Array<{ change: Change; overlap: RevisionOverlap }> = [];
    for (const change of orderedChanges) {
      /*
       * Locate the live target first so we assess the real document position,
       * not the planned offsets which may be stale. A paragraph-unit change
       * carries a paragraph index in `range.start`, not a character offset, so
       * it is resolved to the live paragraph's own character range before the
       * overlap test — otherwise the index was compared against a revision's
       * character offsets. Character text changes are located by their recorded
       * text, unchanged.
       */
      const isParagraph = change.range.unit === "paragraph";
      const located = isParagraph
        ? await locateLiveParagraphTarget(change)
        : await locateLiveTarget(change, views, deletedRanges);
      if (isParagraph && !located.ok) {
        // The live paragraph offsets could not be read; fail closed rather than
        // compare a paragraph index against revision character offsets.
        overlapFailures.push({ change, overlap: { kind: "unknown", reason: located.reason } });
        continue;
      }
      const overlap = assessRevisionOverlap(
        located.ok
          ? {
              ...change,
              range: {
                ...change.range,
                start: located.start,
                end: located.end,
                unit: "character",
              },
            }
          : change,
        revisions,
      );
      if (overlap.kind !== "none") {
        overlapFailures.push({ change, overlap });
      }
    }

    if (overlapFailures.length > 0) {
      const first = overlapFailures[0]!;
      const category: RefusalCategory =
        first.overlap.kind === "foreign"
          ? "revision_overlap"
          : first.overlap.kind === "own"
            ? "already_applied"
            : "revision_inspection_unavailable";
      logger.warn("Revision overlap preflight failed; refusing the entire plan", {
        planId: plan.id,
        changeIds: overlapFailures.map((result) => result.change.id),
        refusalCategory: category,
        governancePolicyRevision: plan.governancePolicyRevision,
        verificationResult: "refused",
      });
      for (const change of plan.changes) {
        const failure = overlapFailures.find((result) => result.change.id === change.id);
        results.push({
          changeId: change.id,
          applied: false,
          error: failure
            ? failure.overlap.kind === "foreign"
              ? `Change overlaps a tracked revision by another author: ${failure.overlap.revision.text.substring(0, 80)}`
              : failure.overlap.kind === "own"
                ? "Change overlaps a ToneForge revision already applied"
                : `Cannot determine revision overlap: ${failure.overlap.kind === "unknown" ? failure.overlap.reason : "unknown"}`
            : "Plan refused because another change overlaps a tracked revision",
        });
      }
      return results;
    }
  }
  const locatedTargets = new Map<string, { start: number; end: number }>();
  const preconditionResults: Array<{
    change: Change;
    matches: boolean;
    reason?: string;
  }> = [];
  for (const change of orderedChanges) {
    try {
      const located = await locateLiveTarget(change, views, deletedRanges);
      if (!located.ok) {
        preconditionResults.push({ change, matches: false, reason: located.reason });
        continue;
      }
      locatedTargets.set(change.id, { start: located.start, end: located.end });
      const verifiedByText =
        change.precondition?.kind === "text" &&
        (change.range.unit === undefined || change.range.unit === "character") &&
        (change.precondition.expectedText.length > 0 || change.range.start === change.range.end);
      if (verifiedByText) {
        /*
         * A located text target is verified by construction: it was found by
         * the recorded text. A second read would only re-measure the same bytes.
         */
        preconditionResults.push({ change, matches: true });
      } else {
        const preResult = await verifyLivePrecondition(change);
        preconditionResults.push({ change, ...preResult });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      preconditionResults.push({ change, matches: false, reason: message });
    }
  }
  const failedPreconditions = preconditionResults.filter((result) => !result.matches);
  if (failedPreconditions.length > 0) {
    logger.warn("Atomic precondition preflight failed; refusing the entire plan", {
      planId: plan.id,
      changeIds: failedPreconditions.map((result) => result.change.id),
      refusalCategory: "local_precondition_failed",
      governancePolicyRevision: plan.governancePolicyRevision,
      verificationResult: "refused",
    });
    return plan.changes.map((change) => {
      const failure = failedPreconditions.find((result) => result.change.id === change.id);
      return {
        changeId: change.id,
        applied: false,
        error: failure
          ? `Atomic precondition preflight failed: ${failure.reason ?? "unknown mismatch"}`
          : "Atomic precondition preflight failed because another change target is stale.",
      };
    });
  }
  for (const change of orderedChanges) {
    const located = locatedTargets.get(change.id);
    try {
      await applySingleChange(
        located
          ? { ...change, range: { ...change.range, start: located.start, end: located.end } }
          : change,
      );
      results.push({ changeId: change.id, applied: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      /*
       * `describeError` (not a bare `message` key) because the content redaction
       * rule matches `/message/i`, which turned every host failure into
       * `[REDACTED_CONTENT]` and made the cause unrecoverable in the console.
       */
      logger.error("Failed to apply change", { changeId: change.id, ...describeError(err) });
      results.push({ changeId: change.id, applied: false, error: message });
    }
  }
  return results;
}

export interface TrackingReport {
  /** True when the adapter could read and control the tracking mode. */
  managed: boolean;
  /** Tracking mode observed before applying (`Off` | `TrackAll` | `TrackMineOnly`). */
  modeBefore?: string;
  /** Tracking mode left behind after restore (absent when restore failed). */
  modeAfter?: string;
  /** Tracked-revision count observed after applying (WordApi 1.6 only). */
  recordedCount?: number;
  /** True when the previous tracking mode could not be restored. */
  restoreFailed?: boolean;
}

export interface ApplyWithTrackingResult {
  results: RevisionResult[];
  tracking: TrackingReport;
}

/**
 * Apply a ChangePlan with revision tracking managed around the mutations.
 *
 * Production application is fail-closed: if the host does not expose a
 * controllable tracking mode, no mutation is attempted. The previous mode is
 * restored after the plan, and the result includes the observed revision
 * count when Word exposes it.
 */
export async function applyChangePlanWithTracking(
  plan: ChangePlan,
  currentDocHash: string,
  allowConflicts = false,
  nodes?: readonly DocumentNode[],
  currentGovernancePolicyRevision?: number,
  policy?: GovernanceProfile,
): Promise<ApplyWithTrackingResult> {
  let refusalProblems: string[];
  try {
    const parsed = ChangePlanSchema.safeParse(plan);
    refusalProblems = parsed.success
      ? validatePlanBeforeApply(
          plan,
          allowConflicts,
          nodes,
          currentGovernancePolicyRevision,
          policy,
        )
      : ["ChangePlan schema is incompatible"];
  } catch (err) {
    setStage01Passed(false);
    const message = err instanceof Error ? err.message : String(err);
    return {
      results: plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: `Plan validation failed: ${message}`,
      })),
      tracking: { managed: false },
    };
  }
  if (refusalProblems.length > 0) {
    setStage01Passed(false);
    return {
      results: plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: `Plan validation failed: ${refusalProblems.join("; ")}`,
      })),
      tracking: { managed: false },
    };
  }
  let enablement: TrackingEnablement;
  try {
    enablement = await enableRevisionTracking();
  } catch (err) {
    setStage01Passed(false);
    const message = err instanceof Error ? err.message : String(err);
    return {
      results: plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: `Managed Track Changes enablement failed; no changes were applied: ${message}`,
      })),
      tracking: { managed: false },
    };
  }
  if (!enablement.managed) {
    setStage01Passed(false);
    return {
      results: plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: "Managed Track Changes could not be established; no changes were applied.",
      })),
      tracking: { managed: false },
    };
  }
  let results: RevisionResult[] = [];
  let modeAfter: string | undefined;
  try {
    try {
      results = await applyChangePlan(
        plan,
        currentDocHash,
        allowConflicts,
        nodes,
        currentGovernancePolicyRevision,
        policy,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results = plan.changes.map((change) => ({
        changeId: change.id,
        applied: false,
        error: `Apply aborted: ${message}`,
      }));
    }
  } finally {
    /*
     * Disarm before awaiting the restore.
     *
     * The guarantee cannot depend on the restore promise settling or succeeding:
     * if the awaited restore hangs or rejects, the adapter must already be
     * disarmed. The catch keeps an unexpected restore rejection from replacing
     * the typed result with a thrown error, while `restoreFailed` still records
     * that the previous tracking mode was not restored.
     */
    setStage01Passed(false);
    try {
      modeAfter = await restoreRevisionTracking(enablement);
    } catch (err) {
      modeAfter = undefined;
      try {
        logger.warn("Failed to restore change tracking mode", {
          message: err instanceof Error ? err.message : String(err),
        });
      } catch {
        // Logging must never mask the disarm or the typed result.
      }
    }
  }
  let recordedCount: number | undefined;
  try {
    recordedCount = enablement.managed ? await countRecordedRevisions() : undefined;
  } catch {
    recordedCount = undefined;
  }
  const tracking: TrackingReport = { managed: enablement.managed };
  if (enablement.modeBefore !== undefined) {
    tracking.modeBefore = enablement.modeBefore;
  }
  if (modeAfter !== undefined) {
    tracking.modeAfter = modeAfter;
  }
  if (recordedCount !== undefined) {
    tracking.recordedCount = recordedCount;
  }
  if (enablement.changed && modeAfter === undefined) {
    tracking.restoreFailed = true;
  }
  return { results, tracking };
}

interface DocumentTrackingView {
  load?: (props: string) => void;
  changeTrackingMode?: unknown;
  trackRevisions?: unknown;
}

function trackingDocument(context: Office.Context): DocumentTrackingView {
  return context.document as unknown as DocumentTrackingView;
}

const KNOWN_TRACKING_MODES: readonly string[] = ["Off", "TrackAll", "TrackMineOnly"];

async function readTrackingMode(): Promise<{ mode: string; desktop: boolean } | undefined> {
  try {
    return await runInWord(async (context) => {
      const doc = trackingDocument(context);
      if (typeof doc.load !== "function") return undefined;
      try {
        doc.load("changeTrackingMode");
        await context.sync();
      } catch {
        return undefined;
      }
      if (
        typeof doc.changeTrackingMode === "string" &&
        KNOWN_TRACKING_MODES.includes(doc.changeTrackingMode)
      ) {
        return { mode: doc.changeTrackingMode, desktop: false };
      }
      try {
        doc.load("trackRevisions");
        await context.sync();
      } catch {
        return undefined;
      }
      if (typeof doc.trackRevisions === "boolean") {
        return { mode: doc.trackRevisions ? "TrackAll" : "Off", desktop: true };
      }
      return undefined;
    });
  } catch {
    return undefined;
  }
}

interface TrackingEnablement {
  managed: boolean;
  modeBefore?: string;
  changed: boolean;
  desktop: boolean;
}

async function enableRevisionTracking(): Promise<TrackingEnablement> {
  const read = await readTrackingMode();
  if (read === undefined) return { managed: false, changed: false, desktop: false };
  if (read.mode !== "Off") {
    return { managed: true, modeBefore: read.mode, changed: false, desktop: read.desktop };
  }
  // Enable tracking for the current user only ("Just Me"). This is the least
  // invasive choice in shared documents — it does not start tracking other
  // people's changes — and it still captures every edit this tool applies,
  // because those edits are made through the current user's Word session.
  // The desktop-only trackRevisions boolean has no per-user mode, so it
  // simply turns tracking on.
  try {
    await runInWord(async (context) => {
      const doc = trackingDocument(context);
      if (read.desktop) {
        (doc as { trackRevisions?: unknown }).trackRevisions = true;
      } else {
        (doc as { changeTrackingMode?: unknown }).changeTrackingMode = "TrackMineOnly";
      }
      await context.sync();
    });
    return { managed: true, modeBefore: read.mode, changed: true, desktop: read.desktop };
  } catch (err) {
    logger.warn("Failed to enable revision tracking; applying unmanaged", {
      message: err instanceof Error ? err.message : String(err),
    });
    return { managed: false, modeBefore: read.mode, changed: false, desktop: read.desktop };
  }
}

async function restoreRevisionTracking(state: TrackingEnablement): Promise<string | undefined> {
  if (!state.changed) return state.modeBefore;
  try {
    await runInWord(async (context) => {
      const doc = trackingDocument(context);
      if (state.desktop) {
        (doc as { trackRevisions?: unknown }).trackRevisions = state.modeBefore !== "Off";
      } else {
        (doc as { changeTrackingMode?: unknown }).changeTrackingMode = state.modeBefore;
      }
      await context.sync();
    });
    return state.modeBefore;
  } catch (err) {
    logger.warn("Failed to restore change tracking mode", {
      message: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  }
}

async function countRecordedRevisions(): Promise<number | undefined> {
  const read = await readTrackedRevisions();
  return read.supported ? read.revisions.length : undefined;
}

async function applySingleChange(change: Change): Promise<void> {
  await runInWord(async (context) => {
    switch (change.type) {
      // Stage 01 Desktop Word verified text insertion and replacement. When
      // revision tracking is enabled by the host, these mutations are tracked.
      case "insertText": {
        requireVerifiedCapability(change.id, "supportsInsertText", "insertText");
        const range = await getRangeByChange(context, change.range);
        // Prefer OOXML route when the host supports it, so the revision is
        // authored under the ToneForge name.
        if (
          STAGE_01_CAPABILITIES?.supportsInsertOoxml === true &&
          typeof range.insertOoxml === "function"
        ) {
          let nextId = 1;
          const markup = buildTrackedRevisionOoxml(change, {
            author: TONE_FORGE_REVISION_AUTHOR,
            date: new Date().toISOString(),
            nextId: () => nextId++,
          });
          if (markup !== null) {
            range.insertOoxml!(markup, resolveInsertLocation());
            break;
          }
        }
        range.insertText(String(change.payload.text), "Replace");
        break;
      }
      case "replaceText": {
        requireVerifiedCapability(change.id, "supportsReplaceText", "replaceText");
        const range = await getRangeByChange(context, change.range);
        if (
          STAGE_01_CAPABILITIES?.supportsInsertOoxml === true &&
          typeof range.insertOoxml === "function"
        ) {
          let nextId = 1;
          const markup = buildTrackedRevisionOoxml(change, {
            author: TONE_FORGE_REVISION_AUTHOR,
            date: new Date().toISOString(),
            nextId: () => nextId++,
          });
          if (markup !== null) {
            range.insertOoxml!(markup, resolveInsertLocation());
            break;
          }
        }
        range.insertText(String(change.payload.text), "Replace");
        break;
      }
      case "deleteRange": {
        requireVerifiedCapability(change.id, "supportsReplaceText", "deleteRange");
        const range = await getRangeByChange(context, change.range);
        if (
          STAGE_01_CAPABILITIES?.supportsInsertOoxml === true &&
          typeof range.insertOoxml === "function"
        ) {
          let nextId = 1;
          const markup = buildTrackedRevisionOoxml(change, {
            author: TONE_FORGE_REVISION_AUTHOR,
            date: new Date().toISOString(),
            nextId: () => nextId++,
          });
          if (markup !== null) {
            range.insertOoxml!(markup, resolveInsertLocation());
            break;
          }
        }
        range.insertText("", "Replace");
        break;
      }
      case "setParagraphFormat": {
        const range = await getRangeByChange(context, change.range);
        requireVerifiedCapability(change.id, "supportsParagraphFormat", "setParagraphFormat");
        const paragraphFormat = range.paragraphFormat;
        if (!paragraphFormat) {
          throw new Error("setParagraphFormat is not supported in this host");
        }

        const alignmentByDomain: Record<"left" | "center" | "right" | "justified", string> = {
          left: "left",
          center: "centered",
          right: "right",
          justified: "justified",
        };
        const payload = change.payload as {
          alignment?: "left" | "center" | "right" | "justified";
          lineSpacing?: number;
          listLevel?: number;
          spaceAfter?: number;
          spaceBefore?: number;
        };
        const properties: Record<string, unknown> = {};
        if (payload.alignment) {
          properties.alignment = alignmentByDomain[payload.alignment];
        }
        if (payload.spaceAfter !== undefined) {
          properties.spaceAfter = payload.spaceAfter;
        }
        if (payload.spaceBefore !== undefined) {
          properties.spaceBefore = payload.spaceBefore;
        }
        if (Object.keys(properties).length > 0) {
          paragraphFormat.set(properties);
        }

        if (change.payload.lineSpacing !== undefined) {
          const paragraphFormatWithSpacing = paragraphFormat as unknown as {
            set?: (properties: Record<string, unknown>) => unknown;
          };
          if (typeof paragraphFormatWithSpacing.set !== "function") {
            throw new Error("setParagraphFormat line spacing is not supported in this host");
          }
          paragraphFormatWithSpacing.set({ lineSpacing: change.payload.lineSpacing });
        }

        if (change.payload.listLevel !== undefined) {
          const listFormat = range.listFormat as unknown as {
            set?: (properties: Record<string, unknown>) => unknown;
          };
          if (typeof listFormat.set !== "function") {
            throw new Error("setParagraphFormat list level is not supported in this host");
          }
          listFormat.set({ listLevelNumber: change.payload.listLevel });
        }
        break;
      }
      case "setCharacterFormat": {
        const range = await getRangeByChange(context, change.range);
        requireVerifiedCapability(change.id, "supportsCharacterFormat", "setCharacterFormat");
        range.font.set(change.payload);
        break;
      }
      case "resetCharacterFormatting": {
        const range = await getRangeByChange(context, change.range);
        requireVerifiedCapability(
          change.id,
          "supportsResetCharacterFormatting",
          "resetCharacterFormatting",
        );
        if (typeof range.font.reset !== "function") {
          throw new Error("resetCharacterFormatting is not supported in this host");
        }
        range.font.reset();
        break;
      }
      case "applyStyle": {
        // Desktop Stage 01 did not verify style application, so callers must
        // provide a positive capability result before this path is reachable.
        requireVerifiedCapability(change.id, "supportsStyles", "applyStyle");
        const range = await getRangeByChange(context, change.range);
        const styleName = change.payload.styleName;
        if (typeof styleName !== "string" || !styleName.trim()) {
          throw new Error("applyStyle requires payload.styleName");
        }
        range.style = styleName;
        break;
      }
      case "insertBreak": {
        requireVerifiedCapability(change.id, "supportsInsertBreak", "insertBreak");
        const range = await getRangeByChange(context, change.range);
        const breakType = (change.payload as { breakType?: "line" | "page" | "nextParagraph" })
          .breakType;
        const enums = resolveBreakEnums(change.id);
        const breakValues: Record<string, Office.BreakType> = {
          line: enums.breakType.LineBreak,
          page: enums.breakType.PageBreak,
          nextParagraph: enums.breakType.NextParagraph,
        };
        const breakValue =
          breakValues[breakType ?? "nextParagraph"] ?? enums.breakType.NextParagraph;
        range.insertBreak(breakValue, enums.insertLocation.After);
        break;
      }
      case "setListLevel": {
        const range = await getRangeByChange(context, change.range);
        requireVerifiedCapability(change.id, "supportsListLevel", "setListLevel");
        const listFormat = range.listFormat;
        if (!listFormat) {
          throw new Error("setListLevel is not supported in this host");
        }
        listFormat.set({ listLevelNumber: change.payload.level });
        break;
      }
      default:
        throw new Error(`Unsupported change type: ${(change as { type: string }).type}`);
    }
    await context.sync();
  });
}

/**
 * Resolve break enums from the live host at runtime.
 *
 * Live Desktop Word (WebView2, 2026-09-22 diagnostics) exposes
 * `Word.BreakType` / `Word.InsertLocation` while `Office.InsertBreakBehavior`
 * (and `Office.BreakType`, which exists only as a TypeScript namespace
 * merge, not a runtime property) is absent. Reading `Office.BreakType`
 * directly would yield `undefined` and crash `insertBreak` in production.
 * Prefer the `Word` global; fall back to the `Office` test-double values so
 * unit tests keep working without a live host.
 */
function resolveBreakEnums(changeId: string): {
  breakType: {
    NextParagraph: Office.BreakType;
    LineBreak: Office.BreakType;
    PageBreak: Office.BreakType;
  };
  insertLocation: { After: Office.InsertLocation };
} {
  const globals = globalThis as unknown as {
    Word?: {
      BreakType?: {
        NextParagraph: Office.BreakType;
        LineBreak: Office.BreakType;
        PageBreak: Office.BreakType;
      };
      InsertLocation?: { After: Office.InsertLocation };
    };
    Office?: {
      BreakType?: {
        NextParagraph: Office.BreakType;
        LineBreak: Office.BreakType;
        PageBreak: Office.BreakType;
      };
      InsertLocation?: { After: Office.InsertLocation };
    };
  };
  const breakType = globals.Word?.BreakType ?? globals.Office?.BreakType;
  const insertLocation = globals.Word?.InsertLocation ?? globals.Office?.InsertLocation;
  if (!breakType || !insertLocation) {
    throw new Error(`insertBreak enums are unavailable in this host (change ${changeId})`);
  }
  return { breakType, insertLocation };
}

/**
 * Resolve the live `InsertLocation` used to replace a range (OOXML route).
 *
 * Real Desktop Word (WebView2, 2026-10-13 diagnostics) exposes the enum on
 * the `Word` global with LOWERCASE members (`replace`, `start`, `end`,
 * `before`, `after`), while `Office.InsertLocation` is only a TypeScript
 * namespace merge and is absent at runtime. Reading the capital `Replace`
 * member threw `TypeError: Cannot read properties of undefined (reading
 * 'Replace')`, and a later guard reported "insert location enum is
 * unavailable". `insertOoxml` also accepts the string literal "Replace", so a
 * host with no enum degrades to that instead of failing.
 */
function resolveInsertLocation(): Office.InsertLocation {
  const globals = globalThis as unknown as {
    Word?: { InsertLocation?: { replace?: Office.InsertLocation } };
  };
  const replace = globals.Word?.InsertLocation?.replace;
  if (replace === undefined) {
    return "Replace" as unknown as Office.InsertLocation;
  }
  return replace;
}

/**
 * Resolve a Range by character offset within the document body.
 *
 * Uses the documented Word JavaScript API: `body.getRange("Whole")` returns
 * a Range covering the entire body, then `range.set({ start, end })`
 * (WordApiDesktop 1.4) narrows it to the planner's character offsets.
 * Bounds are validated against the loaded body text before narrowing so
 * out-of-range plans fail with a clear per-change error instead of a host
 * exception.
 */
async function getRangeByChange(
  context: Office.Context,
  range: ChangeRange,
): Promise<Office.Range> {
  const body = context.document.body;
  const target = range.target ?? { kind: "document" as const };
  body.load("text");
  await context.sync();
  const text = body.text ?? "";
  if (range.start < 0 || range.end > text.length || range.start > range.end) {
    throw new Error(
      `Range [${range.start}, ${range.end}] is out of bounds for document of length ${text.length}`,
    );
  }
  if (range.unit === "paragraph") {
    if (range.end !== range.start + 1) {
      throw new Error(
        `Multi-paragraph range [${range.start}, ${range.end}] is not supported; planning must create one change per paragraph`,
      );
    }
    const paragraphs = body.paragraphs;
    if (!paragraphs) throw new Error("Paragraph-unit target requires Word paragraph collection");
    paragraphs.load("items");
    await context.sync();
    const item = paragraphs.items[target.kind === "paragraph" ? target.index : -1];
    if (!item) throw new Error(`Paragraph target ${range.start} is unavailable`);
    const getRange = (item as unknown as { getRange?: (location: "Whole") => Office.Range })
      .getRange;
    if (typeof getRange !== "function") {
      throw new Error("Word host does not expose Paragraph.getRange('Whole')");
    }
    return getRange.call(item, "Whole");
  }
  if (range.unit === "section") {
    throw new Error("Section-unit changes are not yet resolvable by the Word adapter");
  }
  const whole = body.getRange("Whole");
  /*
   * The change's offsets are raw coordinates — the analysis locates them in
   * `body.text`, the same space `range.set()` counts, so no view translation is
   * needed. The plan's range is half-open and `Range.set` counts the same way
   * (`end` is one past the last character), so it is handed over unchanged.
   */
  whole.set(toWordRangeBounds(range.start, range.end));
  return whole;
}

/** A change's target located in the live document, in `body.text` offsets. */
type LiveTarget = { ok: true; start: number; end: number } | { ok: false; reason: string };

function alignReviewedOffset(
  views: BodyTextViews | undefined,
  reviewedOffset: number,
  deletedRanges: readonly { start: number; end: number }[],
): number {
  if (views !== undefined) {
    const aligned = alignReviewedToRaw(views.fullText, views.rawText, reviewedOffset);
    if (aligned !== -1) return aligned;
  }
  return reviewedToRawOffset(reviewedOffset, deletedRanges);
}

/**
 * Locate a change's target in the live document before any write.
 *
 * The plan's recorded offsets come from the scan, but the document may have
 * moved since — in particular a prior tracked replacement leaves the deleted
 * text in `body.text` while `getReviewedText("Current")` omits it, so a finding
 * planned against the accept-all view lands a few characters short of where
 * `body.text` actually holds the text (ADR-0144). This resolves the target
 * against the live document: the planned position when the live text still
 * matches it, otherwise the occurrence of the recorded text nearest the planned
 * offset. It refuses only when that text cannot be found at all.
 *
 * Character-unit text changes are located by their recorded text. Every other
 * change (paragraph, formatting) keeps its planned offsets; its node/formatting
 * precondition is still checked by `verifyLivePrecondition`.
 */
async function locateLiveTarget(
  change: Change,
  views: BodyTextViews | undefined,
  deletedRanges: readonly { start: number; end: number }[] = [],
): Promise<LiveTarget> {
  const precondition = change.precondition;
  if (
    precondition?.kind !== "text" ||
    (change.range.unit !== undefined && change.range.unit !== "character")
  ) {
    return { ok: true, start: change.range.start, end: change.range.end };
  }
  const expected = precondition.expectedText;
  return runInWord(async (context) => {
    const body = context.document.body;
    body.load("text");
    await context.sync();
    const live = body.text ?? "";
    /*
     * A planned range outside the live text is a stale or corrupt plan, not a
     * target to relocate: refuse it as the bounds guard in `getRangeByChange`
     * always has, rather than silently applying at a position the plan never
     * named.
     */
    if (
      change.range.start < 0 ||
      change.range.end > live.length ||
      change.range.start > change.range.end
    ) {
      return {
        ok: false,
        reason: `Range [${change.range.start}, ${change.range.end}] is out of bounds for document of length ${live.length}`,
      };
    }
    const rawCoordinates = change.range.coordinateSpace === "raw";
    if (expected.length === 0) {
      if (rawCoordinates) {
        return { ok: true, start: change.range.start, end: change.range.end };
      }
      const collapsedStart = alignReviewedOffset(views, change.range.start, deletedRanges);
      return { ok: true, start: collapsedStart, end: collapsedStart };
    }
    if (rawCoordinates) {
      if (live.slice(change.range.start, change.range.end) !== expected) {
        return {
          ok: false,
          reason: `expected text ${JSON.stringify(expected)} was not found at the raw range [${change.range.start}, ${change.range.end}]`,
        };
      }
      return { ok: true, start: change.range.start, end: change.range.end };
    }
    /*
     * The planned offset is in the accept-all view while `live` is the raw view,
     * so it is reconciled before the search: without that, a repeated needle
     * (`"`) can match an earlier live quote than the one the finding named.
     *
     * The reconciliation aligns the two views the host does agree on
     * (`getReviewedText("Current")` vs `body.text`) instead of asking
     * `getTrackedChanges` for the deleted runs: the accept-all view is the raw
     * view with those runs removed, so walking both in step and skipping the
     * extra raw characters reproduces the deleted length. The tracked-changes
     * route is kept as a fallback for hosts that do report the runs, but the
     * host does not for ToneForge's OOXML-authored revisions, which left that
     * route inert and let a repeated needle drift onto an earlier live quote.
     *
     * Occurrences that overlap a tracked deleted range are skipped — a deleted
     * occurrence is not live text, so applying there would rewrite something the
     * user cannot see. Shared with the highlight path (`word/sourceLocator`),
     * which relocates a finding's text the same way.
     */
    const rawStart = alignReviewedOffset(views, change.range.start, deletedRanges);
    const located = locateInRawView(live, expected, rawStart, deletedRanges);
    if (located === -1) {
      return {
        ok: false,
        reason: `expected text ${JSON.stringify(expected)} was not found in the live document`,
      };
    }
    return { ok: true, start: located, end: located + expected.length };
  });
}

/**
 * Locate a paragraph-unit change's live character range.
 *
 * A paragraph-unit change carries a paragraph index in `range.start`, not a
 * character offset, so it cannot be compared against a revision's character
 * offsets directly. `Paragraph.getRange("Whole")` returns the paragraph's own
 * range with `start`/`end` in the raw body text — the same coordinate space the
 * revision offsets use. When either offset is unavailable the result is
 * `ok: false`, so the overlap preflight fails closed rather than comparing a
 * paragraph index against character offsets.
 */
async function locateLiveParagraphTarget(change: Change): Promise<LiveTarget> {
  const target = change.range.target ?? { kind: "document" as const };
  const index = target.kind === "paragraph" ? target.index : change.range.start;
  return runInWord(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    if (!paragraphs) {
      return { ok: false, reason: "Paragraph-unit target requires the Word paragraph collection" };
    }
    paragraphs.load("items");
    await context.sync();
    const item = paragraphs.items[index] as unknown as
      | {
          getRange?: (location: "Whole") => {
            start?: number;
            end?: number;
            load?: (p: string | string[]) => unknown;
          };
        }
      | undefined;
    if (!item || typeof item.getRange !== "function") {
      return { ok: false, reason: `Paragraph target ${index} is unavailable` };
    }
    const range = item.getRange("Whole");
    range?.load?.(["start", "end"]);
    await context.sync();
    if (typeof range?.start !== "number" || typeof range?.end !== "number") {
      return { ok: false, reason: `Paragraph target ${index} served no character offsets` };
    }
    return { ok: true, start: range.start, end: range.end };
  });
}

async function verifyLivePrecondition(
  change: Change,
): Promise<{ matches: boolean; reason?: string }> {
  const precondition = change.precondition;
  if (precondition === undefined) {
    return { matches: true };
  }
  return runInWord(async (context) => {
    const body = context.document.body;
    body.load("text");
    const paragraphs = body.paragraphs;
    if (precondition.kind === "text") {
      await context.sync();
      /*
       * Read the text by slicing body.text at the change's offsets. The offsets
       * come from the analysis, which locates them in body.text — the same space
       * the slice counts. The range API was tried here and served text in a
       * different coordinate space in the real host, causing precondition
       * mismatches on every apply.
       */
      const liveText = (body.text ?? "").slice(change.range.start, change.range.end);
      const result = matchesChangePrecondition(change, {
        text: liveText,
      });
      return result;
    }
    if (!paragraphs) {
      return matchesChangePrecondition(change, {});
    }
    paragraphs.load("items");
    await context.sync();
    const target = change.range.target ?? { kind: "document" as const };
    const index = target.kind === "paragraph" ? target.index : -1;
    const paragraph = paragraphs.items[index] as unknown as
      | {
          text?: string;
          uniqueLocalId?: string;
          style?: string | { name?: string };
          alignment?: string;
          lineSpacing?: number;
          spaceAfter?: number;
          spaceBefore?: number;
          font?: {
            name?: string;
            size?: number;
            color?: string;
            bold?: boolean;
            italic?: boolean;
            underline?: boolean;
          };
          listItem?: { level?: number };
          load?: (properties: string | string[]) => unknown;
        }
      | undefined;
    if (!paragraph) {
      return matchesChangePrecondition(change, {});
    }
    paragraph.load?.([
      "text",
      "uniqueLocalId",
      "style",
      "alignment",
      "lineSpacing",
      "spaceAfter",
      "spaceBefore",
      "font/name",
      "font/size",
      "font/color",
      "font/bold",
      "font/italic",
      "font/underline",
    ]);
    await context.sync();
    const styleName =
      typeof paragraph.style === "string"
        ? paragraph.style
        : typeof paragraph.style?.name === "string"
          ? paragraph.style.name
          : undefined;
    const liveNodeId =
      typeof paragraph.uniqueLocalId === "string" && paragraph.uniqueLocalId.trim().length > 0
        ? `word-paragraph-${paragraph.uniqueLocalId.trim()}`
        : undefined;
    const liveState = {
      ...(typeof paragraph.text === "string" ? { text: paragraph.text } : {}),
      ...(liveNodeId === undefined ? {} : { nodeId: liveNodeId }),
      ...(styleName === undefined ? {} : { styleName }),
      formatting: {
        ...(styleName === undefined ? {} : { styleName }),
        alignment: normalizeLiveAlignment(paragraph.alignment),
        lineSpacing: paragraph.lineSpacing ?? null,
        spaceAfter: paragraph.spaceAfter ?? null,
        spaceBefore: paragraph.spaceBefore ?? null,
        listLevel: null,
        fontName: paragraph.font?.name ?? null,
        fontSize: paragraph.font?.size ?? null,
        fontColor: paragraph.font?.color ?? null,
        bold: paragraph.font?.bold ?? null,
        italic: paragraph.font?.italic ?? null,
        underline: paragraph.font?.underline ?? null,
      },
    };
    const result = matchesChangePrecondition(change, liveState);
    /*
     * Privacy-safe validation of a whole-paragraph mismatch.
     *
     * A paragraph-unit write prefers `Paragraph.getRange("Whole")`, and its node
     * precondition carries the *selection* text as `expectedText`. Word's
     * `Paragraph.text` includes a trailing paragraph mark that a selection
     * normally omits — the exact difference `word/selectionScope`'s
     * `coversWholeParagraph` already strips before it decides the two are the same
     * paragraph. This records lengths and structure, never the text, so a live
     * "target node text changed" refusal can be attributed rather than guessed.
     */
    if (
      !result.matches &&
      precondition.kind === "node" &&
      precondition.expectedText !== undefined
    ) {
      const expected = precondition.expectedText;
      const liveText = typeof paragraph.text === "string" ? paragraph.text : "";
      logger.warn("Node text precondition did not match the live paragraph", {
        refusalCategory: "local_precondition_failed",
        verificationResult: "refused",
        nodeId: precondition.nodeId,
        expectedLength: expected.length,
        liveLength: liveText.length,
        liveEndsWithParagraphMark: /[\r\n\u0007]$/.test(liveText),
        matchesIgnoringTrailingMark: stripParagraphMark(expected) === stripParagraphMark(liveText),
        matchesAfterTrim: expected.trim() === liveText.trim(),
      });
    }
    return result;
  });
}

function normalizeLiveAlignment(value: unknown): "left" | "center" | "right" | "justified" | null {
  if (typeof value !== "string") return null;
  const normalized = value.toLowerCase();
  return normalized === "centered"
    ? "center"
    : normalized === "left" || normalized === "right" || normalized === "justified"
      ? normalized
      : null;
}

export type RefusalCategory =
  | "stale_complete_identity"
  | "local_precondition_failed"
  | "protected_node"
  | "unsupported_capability"
  | "unresolved_semantic_span"
  | "partial_coverage"
  | "approval_required"
  | "conflict"
  | "revision_inspection_unavailable"
  | "revision_overlap"
  | "already_applied";

export interface RefusalDiagnostic {
  category: RefusalCategory;
  planId: string;
  changeId?: string;
  governancePolicyRevision?: number;
  verificationResult: "refused" | "applied_verified" | "verification_failed";
}

export function validatePlanBeforeApply(
  plan: ChangePlan,
  allowConflicts = false,
  nodes?: readonly DocumentNode[],
  currentGovernancePolicyRevision?: number,
  /**
   * The policy the revision check above already confirmed. Supplied so the
   * protection check below consults the author's overrides rather than a
   * hardcoded type list — the two must agree, or a plan validated under one
   * policy could be applied under another.
   */
  policy?: GovernanceProfile,
): string[] {
  const problems: string[] = [];
  if (
    plan.governancePolicyRevision !== undefined &&
    currentGovernancePolicyRevision === undefined
  ) {
    problems.push("Current governance policy revision is required to apply a governed plan");
  } else if (
    plan.governancePolicyRevision !== undefined &&
    currentGovernancePolicyRevision !== undefined &&
    plan.governancePolicyRevision !== currentGovernancePolicyRevision
  ) {
    problems.push(
      `Governance policy revision mismatch: plan ${plan.governancePolicyRevision}, current ${currentGovernancePolicyRevision}`,
    );
  }
  if (plan.schemaVersion !== 2) {
    problems.push("ChangePlan schemaVersion must be 2; legacy or unknown plans are refused");
  }
  if (!plan.docHash || plan.docHash.trim().length === 0) {
    problems.push("ChangePlan.docHash is required");
  }
  if (plan.changes.length === 0) {
    problems.push("ChangePlan has no changes");
  }
  if (plan.stale) {
    problems.push("ChangePlan is stale; re-plan before applying");
  }
  if ((plan.conflicts ?? []).length > 0 && !allowConflicts) {
    problems.push(
      `ChangePlan has ${(plan.conflicts ?? []).length} unresolved conflict(s); review before applying`,
    );
  }
  if (plan.schemaVersion === 2) {
    problems.push(...validateChangePreconditions(plan.changes));
    plan.changes.forEach((change) => {
      if (change.approvalRequired && change.approvalState !== "approved") {
        problems.push(`Change ${change.id} requires explicit approval`);
      }
    });
  }
  const changeIds = new Set(plan.changes.map((change) => change.id));
  if (changeIds.size !== plan.changes.length) {
    const seen = new Set<string>();
    plan.changes.forEach((change) => {
      if (seen.has(change.id)) {
        problems.push(`ChangePlan contains duplicate change id ${change.id}`);
      }
      seen.add(change.id);
    });
  }
  const changeById = new Map(plan.changes.map((change) => [change.id, change]));
  plan.changes.forEach((change) => {
    (change.dependsOn ?? []).forEach((dependency) => {
      if (!changeIds.has(dependency))
        problems.push(`Change ${change.id} depends on missing change ${dependency}`);
    });
  });
  const visitState = new Map<string, "visiting" | "done">();
  const cyclicIds = new Set<string>();
  const visit = (id: string): boolean => {
    const current = visitState.get(id);
    if (current === "visiting") return true;
    if (current === "done") return false;
    visitState.set(id, "visiting");
    let foundCycle = false;
    for (const dependency of changeById.get(id)?.dependsOn ?? []) {
      if (!changeById.has(dependency)) continue;
      if (visit(dependency)) {
        foundCycle = true;
        cyclicIds.add(dependency);
      }
    }
    visitState.set(id, "done");
    if (foundCycle) cyclicIds.add(id);
    return foundCycle;
  };
  plan.changes.forEach((change) => visit(change.id));
  cyclicIds.forEach((id) => problems.push(`Change ${id} has a cyclic dependency`));
  for (const change of plan.changes) {
    if (
      !Number.isInteger(change.range.start) ||
      !Number.isInteger(change.range.end) ||
      change.range.start < 0 ||
      change.range.end < 0 ||
      change.range.start > change.range.end
    ) {
      problems.push(
        `Change ${change.id} has an invalid range [${change.range.start}, ${change.range.end}]`,
      );
    }
    const payloadProblem = validatePayloadForType(change);
    if (payloadProblem !== undefined) {
      problems.push(`Change ${change.id}: ${payloadProblem}`);
    }
    const rangeProblem = getUnsupportedRangeReason(change);
    if (rangeProblem !== undefined) {
      problems.push(rangeProblem);
    }
    if (
      change.precondition?.kind === "text" &&
      change.precondition.expectedText.length === 0 &&
      change.range.start !== change.range.end
    ) {
      problems.push(`Change ${change.id} has an empty text precondition for a non-collapsed range`);
    }
  }

  // Second layer: protection and preservation checks.
  //
  // **Both read the `Change`, not the `Finding` (ADR-0092 / plan D4).** They used
  // to read `finding.nodeIds` and `finding.actual`/`finding.expected`, guarded by
  // `change.findingId`, and both were therefore fail-open: a change with no
  // `findingId`, or a finding with no node ids or no `actual`, produced an empty
  // target set and a skipped check — and the write proceeded. A check that can be
  // switched off by omitting a field is not a check.
  //
  // `findingId` survives as provenance: it is how the deterministic path records
  // which finding produced a change, and where it is present it is still the most
  // specific statement of intent available.
  const findingsById = new Map((plan.findings ?? []).map((finding) => [finding.id, finding]));
  if (nodes === undefined) {
    problems.push("Apply-time document node set is required to verify protected ranges");
  } else if (nodes.length === 0) {
    problems.push("Apply-time document node set is empty; cannot verify protected ranges");
  } else if (!nodes.some((node) => node.type !== "body")) {
    problems.push(
      "Apply-time document node set is degraded (no paragraph nodes were resolved); cannot verify protected ranges",
    );
  } else {
    plan.changes.forEach((change) => {
      const targetIds = resolveTargetNodeIds(change, nodes, findingsById);
      const resolvedNodes = nodes.filter((node) => targetIds.has(node.nodeId));
      if (targetIds.size === 0 || resolvedNodes.length === 0) {
        problems.push(
          `Change ${change.id} targets no resolvable document node; cannot verify protected ranges`,
        );
        return;
      }
      const protectedNode = resolvedNodes.find(
        (node) => !node.editable || isProtectedNode(node, [], policy),
      );
      if (protectedNode) {
        problems.push(
          `Change ${change.id} targets protected range: ${protectedNode.protectionReason ?? protectedNode.type}`,
        );
      }
    });
  }
  plan.changes.forEach((change) => {
    /*
     * Either kind of precondition carries the text the document is expected to
     * hold: a `text` precondition states it outright, and a `node` precondition —
     * which is what a paragraph-unit write must use — states it as
     * `expectedText`. Reading only the first kind would have made the check skip
     * every paragraph-unit write, which is the shape the semantic path prefers.
     */
    const original =
      change.precondition?.kind === "text"
        ? change.precondition.expectedText
        : change.precondition?.kind === "node"
          ? change.precondition.expectedText
          : undefined;
    const proposed = change.type === "deleteRange" ? "" : change.payload["text"];
    if (typeof original !== "string" || typeof proposed !== "string") return;
    const missing = preservationLiterals(original).filter((literal) => !proposed.includes(literal));
    if (missing.length > 0) {
      problems.push(`Change ${change.id} would remove preserved content: ${missing.join(", ")}`);
    }
  });

  return problems;
}

/**
 * Which document nodes a change is about, most specific source first.
 *
 * 1. A declared node identity: `precondition.nodeId` (when the precondition is a
 *    node precondition), `range.target.nodeId`, or `range.target.structuralPath`.
 *    `precondition.nodeId` is included because the live paragraph check resolves
 *    the target by `target.index` and compares against that precondition; ignoring
 *    it here let a paragraph-unit change name a protected node in its precondition
 *    while its offsets matched an unprotected one.
 * 2. For a paragraph-unit change, the node whose `sourceRange.paragraphIndex`
 *    equals `target.index`, falling back to `change.range.start` only when no
 *    paragraph target kind/index is present. A paragraph-unit range's `start`/`end`
 *    are paragraph indices, never character offsets, so it is never compared
 *    against `sourceRange.startOffset`/`endOffset`.
 * 3. `findingId` → the finding's node ids, filtered to nodes that exist. Provenance
 *    is still the most specific thing a deterministic change carries, and dropping
 *    it would weaken the deterministic path for no gain. **Filtered to what is
 *    present**, so when a declared id matches no node the branch falls through to
 *    the span rather than returning an empty set — an empty result is read as "this
 *    change covered nothing at all", which skips the span check the fallback exists
 *    to perform.
 * 4. The span for a character-unit change, resolved against the nodes' source
 *    ranges — the fallback that makes the check fire for a change that names nothing
 *    at all. Both coordinate spaces stay separate: a `coordinateSpace: "raw"` change
 *    compares against each node's `rawStartOffset`/`rawEndOffset`, never its analysis
 *    offsets, and a node that carries no raw offsets cannot match a raw change (fail
 *    closed).
 *
 * A declared identity that resolves to no node, or ambiguously to more than one, is
 * refused (empty set) rather than passed. An empty result means the change named
 * nothing *and* covered no node; that is reported rather than passed, because a
 * change whose span overlaps no known node is precisely what this check exists to
 * catch.
 */
function resolveTargetNodeIds(
  change: Change,
  nodes: readonly DocumentNode[],
  findingsById: ReadonlyMap<string, { nodeIds?: readonly string[] }>,
): Set<string> {
  const target = change.range.target;
  const unit = change.range.unit;
  const resolved = new Set<string>();
  let unresolved = false;

  const addIdentity = (candidates: readonly DocumentNode[]): void => {
    // Exactly one node: none is an unresolved identity and more than one is
    // ambiguous. Both fail closed rather than checking the wrong node.
    if (candidates.length !== 1) {
      unresolved = true;
      return;
    }
    const node = candidates[0];
    if (node !== undefined) resolved.add(node.nodeId);
  };

  const preconditionNodeId =
    change.precondition?.kind === "node" ? change.precondition.nodeId : undefined;
  if (preconditionNodeId !== undefined) {
    addIdentity(nodes.filter((node) => node.nodeId === preconditionNodeId));
  }

  if (unit === "paragraph") {
    if (target === undefined || target.kind !== "paragraph") {
      addIdentity(nodes.filter((node) => node.sourceRange?.paragraphIndex === change.range.start));
    } else {
      const hasNodeIdentity =
        typeof target.nodeId === "string" || typeof target.structuralPath === "string";
      if (typeof target.nodeId === "string") {
        addIdentity(nodes.filter((node) => node.nodeId === target.nodeId));
      }
      if (typeof target.structuralPath === "string") {
        addIdentity(nodes.filter((node) => node.sourcePath === target.structuralPath));
      }
      if (!hasNodeIdentity) {
        addIdentity(nodes.filter((node) => node.sourceRange?.paragraphIndex === target.index));
      }
    }
    return unresolved ? new Set() : resolved;
  }

  if (target !== undefined && target.kind === "paragraph") {
    if (typeof target.nodeId === "string") {
      addIdentity(nodes.filter((node) => node.nodeId === target.nodeId));
    }
    if (typeof target.structuralPath === "string") {
      addIdentity(nodes.filter((node) => node.sourcePath === target.structuralPath));
    }
  }
  if (unresolved) return new Set();
  if (resolved.size > 0) return resolved;

  if (change.findingId !== undefined) {
    const finding = findingsById.get(change.findingId);
    const declared = new Set(finding?.nodeIds ?? []);
    if (declared.size > 0) {
      const present = nodes.filter((node) => declared.has(node.nodeId)).map((node) => node.nodeId);
      if (present.length > 0) return new Set(present);
    }
  }
  // Section-unit spans are indices/counts, not character offsets: never compare
  // them against node source ranges.
  if (unit !== undefined && unit !== "character") return new Set();
  const rawCoordinates = change.range.coordinateSpace === "raw";
  return new Set(
    nodes
      .filter((node) => {
        const range = node.sourceRange;
        if (range === undefined) return false;
        const startOffset = rawCoordinates ? range.rawStartOffset : range.startOffset;
        const endOffset = rawCoordinates ? range.rawEndOffset : range.endOffset;
        if (startOffset === undefined || endOffset === undefined) return false;
        if (change.range.start === change.range.end) {
          return startOffset <= change.range.start && endOffset >= change.range.end;
        }
        // Half-open overlap, so a non-empty span matches every node it touches.
        return startOffset < change.range.end && endOffset > change.range.start;
      })
      .map((node) => node.nodeId),
  );
}

function validatePayloadForType(change: Change): string | undefined {
  const payload = change.payload as Record<string, unknown>;
  switch (change.type) {
    case "insertText":
    case "replaceText":
      if (typeof payload["text"] !== "string" || payload["text"].length === 0) {
        return `${change.type} requires a non-empty payload.text`;
      }
      return undefined;
    case "applyStyle":
      if (typeof payload["styleName"] !== "string" || payload["styleName"].trim().length === 0) {
        return "applyStyle requires a non-empty payload.styleName";
      }
      return undefined;
    case "resetCharacterFormatting":
      if (Object.keys(payload).length > 0) {
        return "resetCharacterFormatting does not accept a payload";
      }
      return undefined;
    case "setListLevel":
      if (
        typeof payload["level"] !== "number" ||
        !Number.isInteger(payload["level"]) ||
        payload["level"] < 0 ||
        payload["level"] > 8
      ) {
        return "setListLevel requires an integer payload.level from 0 through 8";
      }
      return undefined;
    default:
      return undefined;
  }
}
