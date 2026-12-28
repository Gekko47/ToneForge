import {
  setTaskpaneTarget,
  type TaskpaneAction,
  type TaskpaneTarget,
} from "../shared/office/taskpaneNavigation";
import { showTaskpane } from "../shared/office/taskpaneVisibility";

/**
 * Send the pane to a page, and open it.
 *
 * The buttons run in the pane's own page (ADR-0193), so opening it keeps the review that
 * is on screen, and there is only one page Word can show.
 */
async function routeToTaskpane(target: TaskpaneTarget, action?: TaskpaneAction): Promise<void> {
  setTaskpaneTarget(target, action);
  await showTaskpane();
}

export async function openTaskpane(): Promise<void> {
  await routeToTaskpane("review");
}

export async function openGovernance(): Promise<void> {
  await routeToTaskpane("review");
}

export async function openFindings(): Promise<void> {
  await routeToTaskpane("findings");
}

/**
 * Open AI Review and wait.
 *
 * There is one review surface and it starts nothing on arrival. The pane shows
 * the disclosure — scope, provider, and what a model may get wrong — and the
 * user chooses to run it.
 */
export async function reviewForConsistency(): Promise<void> {
  await routeToTaskpane("ai-review");
}

export async function openProfile(): Promise<void> {
  await routeToTaskpane("profile");
}

/**
 * Open the Governance Policy tab and wait.
 *
 * Policy authoring touches protected-setting flags, so this deliberately does
 * not start anything: the page must render the current policy before a person
 * can change what Apply is permitted to do.
 */
export async function openGovernancePolicy(): Promise<void> {
  await routeToTaskpane("governance-policy");
}

/**
 * Open the governance page and actually scan.
 *
 * This command previously only opened the pane, so a user who pressed a button
 * labelled "Scan Now" got a page and had to press Scan a second time. The
 * request travels with the navigation, and the pane runs it on arrival.
 */
export async function scanNow(): Promise<void> {
  await routeToTaskpane("review", "scan");
}

export async function openTroubleshooting(): Promise<void> {
  await routeToTaskpane("debugging");
}

/**
 * Open Semantic Review and read the live selection into it.
 *
 * This is the context-menu entry point. The user right-clicked *this text*, so
 * making them select it again would be asking them to repeat the gesture that
 * brought them here. Reading a selection is a local Word call — nothing is sent
 * anywhere — and the review still needs its own explicit click, so arriving here
 * has not started a request.
 *
 * Renamed from `openSemanticStyle` in P9. It never opened the style page; it
 * opened the page the semantic control was on, and the name followed the
 * command's old label ("Check Semantic Style") rather than what it did. The
 * handler and the target move together for that reason.
 */
export async function openSemanticReview(): Promise<void> {
  await routeToTaskpane("semantic-review", "read-selection");
}

/*
 * The names the XML manifest calls, as globals on this page. Each delegates, so both
 * manifests reach the pane the same way.
 */

export async function ToneForgeSemantic(): Promise<void> {
  await openSemanticReview();
}

export async function ToneForgeScan(): Promise<void> {
  await scanNow();
}

export async function ToneForgeFindings(): Promise<void> {
  await openFindings();
}

export async function ToneForgeReview(): Promise<void> {
  await reviewForConsistency();
}

export async function ToneForgeProfile(): Promise<void> {
  await openProfile();
}

export async function ToneForgeGovernancePolicy(): Promise<void> {
  await openGovernancePolicy();
}

export async function ToneForgeTroubleshooting(): Promise<void> {
  await openTroubleshooting();
}
