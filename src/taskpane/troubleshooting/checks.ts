/**
 * The one place that knows why the pane is not doing what someone expects.
 *
 * This was a single function inside the troubleshooting panel, which meant the
 * panel could answer the question only if the user had already found the panel.
 * Every other surface that refuses an action — Apply, the semantic rewrite, the
 * ribbon button — knows the reason and was repeating it in its own words, or
 * not saying it at all.
 *
 * Two rules make this a registry rather than a list of strings:
 *
 * 1. **Every remedy names its target.** Not "check your settings" — the actual
 *    control, by the label the user will find on screen, and the page it lives
 *    on. A remedy that does not say where to go is the same non-answer the
 *    panel was already giving, one level of indirection further away.
 *
 * 2. **Only true situations are returned.** A page people arrive at *because
 *    something is wrong* that lists every possible symptom makes the one line
 *    that matters indistinguishable from the four that do not apply.
 *
 * Pure by construction: state in, notes out. Nothing here reads the store, so
 * any surface can call it, and a check cannot disagree with itself.
 */
import type { CoverageReport } from "../../core/domain/DocumentSnapshot";
import type { DecisionFallbackPolicy } from "../../core/domain/LlmRole";
import type { SemanticFailureCode } from "../../analysis/semantic/failures";
import { MAX_REVIEW_SELECTION_CHARS } from "../semantic/gates";

/**
 * Where a remedy actually lives.
 *
 * A label rather than a navigation target, deliberately. The pane's own
 * destinations (`TaskPaneDestination`) and the command layer's
 * (`TaskpaneTarget`) are different unions with no mapping between them, and
 * inventing one to make these buttons work would couple this registry to the
 * Dashboard for no gain: the user still has to find the control on the page
 * they are sent to. Naming the control precisely is what makes the remedy
 * actionable; a link that lands them one screen early is not.
 */
export interface RemedyTarget {
  /**
   * The full path as the user walks it, e.g.
   * "General Settings → Scanning → Scan automatically as the document changes".
   */
  label: string;
}

/** One situation the user is actually in, with what to do about it. */
export interface TroubleshootingNote {
  id: string;
  /** How it presents, in the user's words rather than the product's. */
  situation: string;
  cause: string;
  remedy: string;
  remedyTarget: RemedyTarget;
}

export interface TroubleshootingInput {
  autoScan: boolean;
  trackedEditing: boolean;
  coverage: CoverageReport | null;
  /** A semantic profile is in effect, so the review has a voice to match. */
  semanticProfileActive: boolean;
  /** A provider is configured and reachable enough to send a request to. */
  providerConfigured: boolean;
  /**
   * Raw-text consent, as currently saved.
   *
   * Read rather than assumed, because it is a decision the user can withdraw
   * in Settings while every other prerequisite stays true. A panel that listed
   * the missing provider but not the withdrawn consent would send someone to
   * configure something they already have.
   */
  rawTextConsent: boolean;
  /** Changes queued in the plan, and how many of them the user has reviewed. */
  plannedCount: number;
  reviewedCount: number;
  /**
   * Whether Semantic Review currently holds a selection to review.
   *
   * `null` when the tab has not reported one either way. A check that fired on
   * `null` would report a blocker the pane has not established: the page simply
   * has not been opened, which is not a fault.
   */
  semanticSelectionCaptured: boolean | null;
  /**
   * Characters in the captured selection, or `null` when none is held.
   *
   * A number rather than a boolean because the refusal is a *size*: the gate
   * caps a review at `MAX_REVIEW_SELECTION_CHARS` and says so above the cap
   * rather than truncating. A registry that could only say "too long" would send
   * the user to check their selection with no way to judge how much of it to
   * cut. Quoting the cap here keeps the number in one place.
   */
  semanticSelectionChars: number | null;
  /**
   * Whether the last semantic revision on screen was refused by the local
   * preservation check.
   *
   * The gate is `preservationPassed`, and this records the same fact for a panel
   * the user reaches *after* the page has been navigated away from — which is
   * when they discover Apply was never going to work. Without it the only
   * explanation lives on a page they have already left.
   */
  semanticPreservationRefused: boolean;
  /**
   * The failure code the Semantic Review page last reported, if any.
   *
   * Optional rather than `| null` so a caller that has never observed a failure
   * does not have to say so. Absence means "nothing to report", which is the same
   * distinction `semanticSelectionCaptured` draws — a check that fired on absence
   * would report a fault the pane never established.
   */
  semanticFailureCode?: SemanticFailureCode | null;
  /**
   * The last Consistency Review's own account of how much of the document it
   * compared, or `null` when no report has been produced.
   *
   * A projection of the report rather than the report itself. The registry is
   * pure and takes state, not engine objects, and every field it needs is here:
   * whether a model was consulted, whether the comparison was exhaustive, and
   * the engine's own sentences about what it left out — quoted rather than
   * reworded, so the number of skipped comparisons is the engine's number.
   */
  consistency: {
    usedModel: boolean;
    /** False when some cross-window pairs were never compared. */
    complete: boolean;
    /** The engine's own limitation sentences, verbatim. */
    limitations: readonly string[];
    /**
     * Candidates the decision model left unresolved, or that had no model to
     * ask. The honest residue: a run can be complete and still carry it, so it
     * is reported separately from `complete`.
     */
    unresolved: number;
    /**
     * True when the decision model's output could not be read as JSON at all.
     *
     * Distinct from `unresolved`: a partial answer leaves some questions
     * unresolved, while an unreadable response means the model ignored the
     * output contract. Both are residue, but only the second is a parse failure
     * the user can act on.
     */
    decisionParseFailed: boolean;
  } | null;
  /**
   * Whether the consistency decision role has a usable connection.
   *
   * The decision role is a separate binding from the general role. When it is
   * unbound, the deterministic engine still produces its provable outcomes, but
   * the ambiguous residue is left unresolved — a different situation from a run
   * that consulted no model at all.
   */
  decisionRoleConfigured: boolean;
  /**
   * What happens when no decision model is bound.
   *
   * `unresolved` leaves the residue unresolved; `general_model` reuses the
   * general provider as a degraded fallback. The two produce the same
   * `unresolved` count for different reasons, so the remedy differs.
   */
  decisionFallbackPolicy: DecisionFallbackPolicy;
  /**
   * Whether `Office.contextMenu.requestUpdate` was reachable in the last probe.
   *
   * `null` until the probe has run. This is the runtime API and nothing more —
   * it cannot establish that Word rendered a declared menu, so a check built on
   * it must say which of the two it is talking about.
   */
  contextMenuApi: boolean | null;
  /**
   * Whether this host can replace a character range (`Range.set`).
   *
   * `null` until the probe has run. `Range.set` is WordApiDesktop 1.4 and is
   * absent on Word on the web, so a partial selection can be reviewed on a host
   * that cannot be written back to. The refusal is stated at apply time; this is
   * what lets the panel state it *before* the user spends a model call finding
   * out.
   */
  rangedReplacementSupported: boolean | null;
}

/**
 * Text that may need the state to phrase itself.
 *
 * A cause that says "3 changes are waiting" has to be built from the input, and
 * hard-coding the number in a registry that outlives the session it was written
 * for is a way to state something false. Only one entry needs this; the rest
 * are plain strings so the common case stays readable.
 */
type CheckText = string | ((input: TroubleshootingInput) => string);

/**
 * The control a remedy sends the user to, when the control depends on the state.
 *
 * A cross-report review that was *skipped* and one that *failed* are the same
 * situation with two different causes, and the two causes sit behind two
 * different controls. Naming one of them for both would satisfy rule 1 while
 * sending the user to a setting that cannot unblock them.
 */
type CheckTarget = RemedyTarget | ((input: TroubleshootingInput) => RemedyTarget);

interface TroubleshootingCheck {
  id: string;
  appliesTo: (input: TroubleshootingInput) => boolean;
  situation: string;
  cause: CheckText;
  remedy: CheckText;
  remedyTarget: CheckTarget;
}

function resolve(text: CheckText, input: TroubleshootingInput): string {
  return typeof text === "string" ? text : text(input);
}

/**
 * Whether a setting could still give the next run a model.
 *
 * A run that consulted no model is only explained by a missing provider or a
 * withdrawn consent. When both are already in place, there is nothing in
 * Settings that accounts for it, and naming a setting sends the user looking
 * for a cause that is not there.
 */
function modelBlockedBySettings(input: TroubleshootingInput): boolean {
  return input.providerConfigured !== true || input.rawTextConsent !== true;
}

function resolveTarget(target: CheckTarget, input: TroubleshootingInput): RemedyTarget {
  return typeof target === "function" ? target(input) : target;
}

/**
 * Ordered by how often it turns out to be the answer, not by id.
 *
 * The first two account for most visits: the pane looks idle, or the one
 * button that writes to the document is greyed out. The last three are the
 * situations that were missing: a rewrite that produced nothing, a consistency
 * review that reported without having consulted a model, and a context-menu
 * entry that never appeared. They follow the settings checks because each of
 * them is usually the *consequence* of one of those, and the setting is what
 * actually has to change.
 */
const CHECKS: readonly TroubleshootingCheck[] = [
  {
    id: "auto-scan-off",
    appliesTo: (input) => input.autoScan === false,
    situation: "Findings stop updating while I type",
    cause:
      "Automatic scanning is switched off. ToneForge is not watching the document, so nothing it has not already read can change.",
    remedy:
      "Switch it back on, or press Re-scan now on Deterministic Review. The manual scan is not affected by this setting, and the findings and pending changes you already have are not affected either.",
    remedyTarget: {
      label: "General Settings → Scanning → Scan automatically as the document changes",
    },
  },
  {
    id: "tracked-editing-off",
    appliesTo: (input) => input.trackedEditing === false,
    situation: "Apply is refused, or the host says tracked changes are unavailable",
    cause:
      "Tracked editing is not enabled for this host. ToneForge will not write a change it cannot record as a reviewable Word revision — Track Changes cannot be bypassed.",
    remedy:
      "Enable it. The host probe runs as part of the change, so this one also tells you whether this Word can support tracked changes at all.",
    remedyTarget: {
      label: "General Settings → Tracked editing → Allow ToneForge to apply tracked changes",
    },
  },
  {
    id: "nothing-reviewed",
    appliesTo: (input) => input.plannedCount > 0 && input.reviewedCount === 0,
    situation: "Apply is unavailable even though there are pending changes",
    cause: (input) =>
      `Apply writes only the findings you have reviewed. ${
        input.plannedCount === 1
          ? "One change is waiting"
          : `${input.plannedCount} changes are waiting`
      }, and none has been marked reviewed yet. This is deliberate: ToneForge will not write a change you have not looked at.`,
    /*
     * The action is named "Approve", not "Review".
     *
     * There is no control called Review anywhere in the pane: the finding card
     * offers Approve (include this correction in the reviewed plan) and Skip, and
     * `Dashboard` states the same definition. A remedy that names a button the
     * reader cannot find is the failure ADR-0069 exists to prevent.
     */
    remedy:
      "Approve each finding you want applied, then Apply becomes available for exactly those findings and no others.",
    remedyTarget: {
      label: "Deterministic Review → Findings → Approve on each finding you want applied",
    },
  },
  {
    id: "no-semantic-profile",
    appliesTo: (input) => input.semanticProfileActive === false,
    situation:
      "Semantic Review has no style to measure against, and the ribbon's semantic button is greyed out",
    cause:
      "A semantic profile says how the writing should sound, so with none active there is nothing to measure, nothing to edit, and no voice for a review to match.",
    remedy:
      "Create one on Semantic Style. Identify style needs a sample of a few paragraphs; Create empty profile gives you a blank one to fill in by hand, with no sample and no provider involved.",
    remedyTarget: {
      label: "Semantic Style → Semantic profiles → Create empty profile",
    },
  },
  {
    id: "no-provider",
    appliesTo: (input) => input.providerConfigured === false,
    situation: "Semantic Review and Consistency Review are unavailable",
    cause:
      "No AI provider is configured. The deterministic checks and the whole of Deterministic Review still work; only the parts that send your text to a model are unavailable.",
    remedy:
      "Add a provider and a key. Nothing is sent anywhere until you also allow it — the two permissions are separate and both are yours to grant.",
    remedyTarget: {
      label: "LLM Settings → LLM connections → Connect a provider",
    },
  },
  {
    id: "no-raw-text-consent",
    appliesTo: (input) =>
      input.rawTextConsent === false && input.providerConfigured && input.semanticProfileActive,
    situation: "Semantic Review is unavailable even though everything else is set up",
    cause:
      "Sending your text to a provider is switched off. The provider and the semantic profile are both ready, so nothing else is missing — the review is refused because that one permission has not been granted.",
    remedy:
      "Turn it on. Nothing is sent anywhere until you do, and you can withdraw it again in Settings at any time.",
    remedyTarget: {
      label: "LLM Settings → Redaction and consent → Allow semantic analysis",
    },
  },
  {
    id: "semantic-provider-unreachable",
    appliesTo: (input) =>
      input.semanticFailureCode === "E_PROVIDER_UNREACHABLE" ||
      input.semanticFailureCode === "E_PROVIDER_RATE_LIMIT" ||
      input.semanticFailureCode === "E_PROVIDER_SERVER",
    situation: "The last semantic review could not get an answer from the provider",
    cause: (input) =>
      input.semanticFailureCode === "E_PROVIDER_RATE_LIMIT"
        ? "The provider answered that it is busy. The request was retried with a spread-out wait and was still refused, so the limit is on the account rather than on this one request."
        : "The provider was not reachable, or answered with an error, for every attempt this review made. Nothing was written to the document.",
    remedy:
      "Review the selection again in a moment. If it keeps failing, check the connection's endpoint and key in LLM Settings.",
    remedyTarget: {
      label: "LLM Settings → LLM connections → the connection Semantic Review uses",
    },
  },
  {
    id: "semantic-response-unreadable",
    appliesTo: (input) =>
      input.semanticFailureCode === "E_RESPONSE_SCHEMA_INVALID" ||
      input.semanticFailureCode === "E_RESPONSE_EMPTY",
    situation: "The model's answer could not be read as a review",
    cause:
      "The provider answered, and the answer was not in the shape a review has to take. ToneForge asked once more with the format restated, and that answer could not be read either. Nothing was written to the document.",
    remedy:
      "Review the selection again — a different answer is often readable. A shorter selection gives the model less to reproduce, which is where this usually comes from.",
    remedyTarget: {
      label: "Semantic Review → Use current selection → Review selection",
    },
  },
  {
    id: "semantic-apply-failed",
    appliesTo: (input) => input.semanticFailureCode === "E_APPLY_FAILED",
    situation: "An approved revision could not be written to the document",
    cause:
      "The write threw before it reported completion. The apply path writes one tracked change at a time and reports the outcome per change, so a throw means the change was not recorded. It is a fault rather than a refusal, and it is reported as one.",
    remedy:
      "Check the document for a partial tracked change, then review the selection again. The revision is re-checked against the selection at write time, so a selection that has moved is refused rather than applied in the wrong place.",
    remedyTarget: {
      label: "Semantic Review → Review selection",
    },
  },
  {
    id: "coverage-incomplete",
    appliesTo: (input) => input.coverage !== null && input.coverage.complete === false,
    situation: "There are fewer findings than I expected",
    cause:
      "Coverage is incomplete: some or all of the in-scope text was not checked, so the findings shown are an unknown subset of the problems present rather than a shorter list of them.",
    remedy:
      "Read Analysis coverage diagnostics below for exactly which parts were skipped and why. Anything listed under unsupported is a host limitation, not something a setting here will change.",
    remedyTarget: {
      label: "Troubleshooting → Analysis coverage diagnostics",
    },
  },
  {
    id: "semantic-review-has-no-selection",
    appliesTo: (input) => input.semanticSelectionCaptured === false,
    situation: "Review selection is greyed out, and pressing Use current selection changes nothing",
    cause:
      "A review works on the text you select, not on the document, and nothing has been read yet, so the button is disabled. Reading the selection is a local Word call and sends nothing; anything else the review needs is reported separately, if it is also missing.",
    remedy:
      "Select the text you want reviewed in Word itself, then press Use current selection on Semantic Review and the selection appears above the button.",
    remedyTarget: {
      label: "Semantic Review → Use current selection",
    },
  },
  {
    id: "semantic-selection-too-long",
    appliesTo: (input) =>
      input.semanticSelectionChars !== null &&
      input.semanticSelectionChars > MAX_REVIEW_SELECTION_CHARS,
    situation:
      "Review selection is greyed out although text is selected and everything else is set up",
    cause: (input) =>
      `The selection is ${input.semanticSelectionChars?.toLocaleString() ?? 0} characters, and a single review is capped at ${MAX_REVIEW_SELECTION_CHARS.toLocaleString()}. The cap is stated rather than silently shortened: a review of the first ${MAX_REVIEW_SELECTION_CHARS.toLocaleString()} characters of a passage is not a review of the passage.`,
    remedy:
      "Select less text, or review the passage in two passes. Nothing about the document has changed, and the selection you made is still there.",
    remedyTarget: {
      label: "Semantic Review → Use current selection, then narrow the selection in Word",
    },
  },
  {
    id: "semantic-preservation-refused",
    appliesTo: (input) => input.semanticPreservationRefused === true,
    situation: "Apply revision is greyed out on a review that was produced successfully",
    cause:
      "The revision changes something this machine's local check protects — a date, a number, a name, or a negation — so it is not offered for writing. The check runs on your machine, before any write, and it is the reason a review can be produced and still not be applicable.",
    remedy:
      "Regenerate the review, or keep the original and edit the passage yourself. The protection cannot be switched off, and nothing has been written to the document either way.",
    remedyTarget: {
      label: "Semantic Review → Regenerate review",
    },
  },
  {
    id: "consistency-review-partial",
    appliesTo: (input) =>
      input.consistency !== null &&
      (input.consistency.complete === false || input.consistency.usedModel === false),
    situation:
      "The consistency review carried a limit on what it compared, which is not the same as it having checked everything",
    cause: (input) => {
      const run = input.consistency;
      if (run === null) return "";
      const parts: string[] = [];
      if (run.usedModel === false) {
        parts.push(
          "No model was consulted, so every result came from the deterministic comparisons alone — a document whose contradictions depend on meaning rather than on dates and totals would pass this review cleanly.",
        );
      }
      if (run.complete === false) {
        parts.push(
          `Some comparisons were never made: ${run.limitations.join(" ") || "the engine reported an incomplete pass without saying which pairs it left out."}`,
        );
      }
      return parts.join(" ");
    },
    remedy: (input) => {
      const run = input.consistency;
      if (run === null) return "";
      if (run.usedModel === false && modelBlockedBySettings(input)) {
        return "Configure a provider so the cross-report checks have a model to consult. They are separate from the deterministic comparisons, which have already run and are unaffected; the deterministic results you have are not thrown away.";
      }
      if (run.usedModel === false) {
        // A provider is configured and consent is granted, so there is no setting
        // to change. Saying so is the useful half; the other half is that the
        // review still carries a limit, and reading it is what the run offers.
        return "A provider is configured and sending your text is already allowed, so nothing in LLM Settings accounts for this run consulting no model. The cross-report checks were left unadjudicated on this pass; the deterministic comparisons ran and are unaffected. Read the limitation stated with the results before treating the review as a clean bill of health.";
      }
      return "This is a bound on the engine, not a setting you can raise. Every statement was still examined — what was skipped is a counted set of comparisons between statements in different windows, and the exact count is stated above the findings.";
    },
    remedyTarget: (input) =>
      input.consistency?.usedModel === false && modelBlockedBySettings(input)
        ? { label: "LLM Settings → LLM connections → Connect a provider" }
        : { label: "Consistency Review → Results → the coverage line above the findings" },
  },
  {
    id: "decision-role-unbound",
    appliesTo: (input) =>
      input.consistency !== null &&
      input.consistency.unresolved > 0 &&
      input.consistency.decisionParseFailed === false &&
      input.decisionRoleConfigured === false &&
      input.decisionFallbackPolicy === "unresolved",
    situation: "The consistency review left some comparisons unresolved",
    cause:
      "No decision model is bound and the fallback policy is 'unresolved', so the comparisons the deterministic engine could not settle were reported as unresolved rather than adjudicated. The deterministic results are complete and unaffected.",
    remedy:
      "Bind a decision model on the AI roles dashboard, or set the fallback policy to reuse the general model. Binding a dedicated model is the intended path: the general model was not prompted for adjudication.",
    remedyTarget: {
      label: "LLM Settings → LLM connections → Consistency decision LLM → Connect a provider",
    },
  },
  {
    id: "decision-fallback-general",
    appliesTo: (input) =>
      input.consistency !== null &&
      input.consistency.unresolved > 0 &&
      input.consistency.decisionParseFailed === false &&
      input.decisionRoleConfigured === false &&
      input.decisionFallbackPolicy === "general_model",
    situation:
      "The consistency review adjudicated with the general model and still left comparisons unresolved",
    cause:
      "No decision model is bound, so the fallback policy reused the general model for adjudication. The general model was not prompted for that purpose, and it did not settle every comparison it was asked about.",
    remedy:
      "Bind a dedicated decision model. The general model stays in use for extraction and semantic review; the decision role is a separate binding with its own prompt.",
    remedyTarget: {
      label: "LLM Settings → LLM connections → Consistency decision LLM → Connect a provider",
    },
  },
  {
    id: "decision-parse-failed",
    appliesTo: (input) =>
      input.consistency !== null && input.consistency.decisionParseFailed === true,
    situation: "The decision model's answers could not be read",
    cause:
      "The decision model returned output that was not valid JSON, so none of its answers could be used and every comparison it was asked about stayed unresolved. This is a model or prompt problem, not a document problem.",
    remedy:
      "Try a different decision model, or run the review again. The deterministic comparisons ran and are unaffected.",
    remedyTarget: {
      label: "LLM Settings → LLM connections → Consistency decision LLM → Model",
    },
  },
  {
    id: "context-menu-api-absent",
    appliesTo: (input) => input.contextMenuApi === false,
    situation: "ToneForge does not appear in the right-click menu",
    cause:
      "The host probe found that this Word build does not expose Office.contextMenu.requestUpdate, so the add-in cannot add a right-click entry from inside itself. The same actions are on the ribbon, and the whole of Deterministic Review works.",
    remedy:
      "Use the ribbon instead. This is a host limitation rather than a setting: no control in ToneForge turns the context menu on, and a menu that is absent here cannot be restored from inside the add-in.",
    remedyTarget: {
      label: "Add-ins ribbon → Deterministic Review group",
    },
  },
  {
    id: "semantic-ranged-replace-unsupported",
    appliesTo: (input) => input.rangedReplacementSupported === false,
    situation:
      "A revision of part of a paragraph cannot be written, on a host that can write a whole paragraph",
    cause:
      "Replacing part of a paragraph needs Range.set, which is WordApiDesktop 1.4 and is not available in Word on the web. Replacing a whole paragraph does not — it goes through Paragraph.getRange, which every host has — so a whole-paragraph selection works here and a partial one does not.",
    remedy:
      "Select the whole paragraph and review it again. This is a host limitation rather than a setting: no control in ToneForge adds ranged replacement to a Word that does not have it.",
    remedyTarget: {
      label: "Semantic Review → Use current selection, then select the whole paragraph in Word",
    },
  },
];

/** The situations currently true, most likely first. */
export function diagnoseSituation(input: TroubleshootingInput): TroubleshootingNote[] {
  return CHECKS.filter((check) => check.appliesTo(input)).map((check) => ({
    id: check.id,
    situation: check.situation,
    cause: resolve(check.cause, input),
    remedy: resolve(check.remedy, input),
    remedyTarget: resolveTarget(check.remedyTarget, input),
  }));
}

/** The ids of every situation this registry can report, whether true or not. */
export function troubleshootingCheckIds(): readonly string[] {
  return CHECKS.map((check) => check.id);
}
