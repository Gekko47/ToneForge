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
import { MAX_REVIEW_SELECTION_CHARS, type SemanticFailureCode } from "../../shared/semanticReview";
import { CONTROL_LABEL, REMEDY_PATH } from "../../shared/utils/controlLabels";

/**
 * Where a remedy actually lives.
 *
 * A label rather than a navigation target, deliberately. The pane's own
 * destinations (`TaskPaneDestination`) and the command layer's
 * (`TaskpaneTarget`) are different unions with no mapping between them, and
 * inventing one to make these buttons work would couple this registry to the
 * pane for no gain: the user still has to find the control on the page
 * they are sent to. Naming the control precisely is what makes the remedy
 * actionable; a link that lands them one screen early is not.
 */
export interface RemedyTarget {
  /**
   * The full path as the user walks it, e.g.
   * "Settings → General → Checking → Check as I type".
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
  /** Why the current Accept control is unavailable, or `null` when it is allowed. */
  acceptBlocker: string | null;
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
   * the sentences the review page shows about what was left out, so the two
   * places never disagree.
   */
  consistency: {
    usedModel: boolean;
    /** False when some cross-window pairs were never compared. */
    complete: boolean;
    /** What the run left out, in the sentences shown under What was checked. */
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
    cause: "Check as I type is switched off, so ToneForge reads the document only when you ask.",
    remedy: "Switch it back on, or press Review again on Full review.",
    remedyTarget: {
      label: "Settings → General → Checking → Check as I type",
    },
  },
  {
    id: "tracked-editing-off",
    appliesTo: (input) => input.trackedEditing === false,
    situation: "ToneForge will not change the document",
    cause:
      "Changes are switched off. ToneForge only ever changes text as a tracked change that you can reject.",
    remedy: "Switch changes on. This also tells you whether this version of Word supports them.",
    remedyTarget: {
      label: "Settings → General → Tracked changes → Let ToneForge change the document",
    },
  },
  {
    id: "accept-blocked",
    appliesTo: (input) => input.acceptBlocker !== null,
    situation: "Accept is unavailable for the findings on screen",
    cause: (input) => input.acceptBlocker ?? "",
    remedy:
      "Resolve that blocker, then open a finding and press Accept. Every change appears as a tracked change.",
    remedyTarget: {
      label: REMEDY_PATH.acceptFindingsControl,
    },
  },
  {
    id: "no-semantic-profile",
    appliesTo: (input) => input.semanticProfileActive === false,
    situation: "Selection has no tone profile to compare with",
    cause: "A tone profile says how the writing should sound. None is in use.",
    remedy:
      "Add one in Profile, Tone. Learn it from a few paragraphs, or start blank and fill it in yourself.",
    remedyTarget: {
      label: "Profile → Tone → Start blank",
    },
  },
  {
    id: "no-provider",
    appliesTo: (input) => input.providerConfigured === false,
    situation: "Tone, Substance and Selection reviews are unavailable",
    cause:
      "No AI provider is configured. Style checks still work; only the parts that send your text to a model are unavailable.",
    remedy:
      "Add a provider and a key. Nothing is sent anywhere until you also allow it — the two permissions are separate and both are yours to grant.",
    remedyTarget: {
      label: REMEDY_PATH.generalProvider,
    },
  },
  {
    id: "no-raw-text-consent",
    appliesTo: (input) =>
      input.rawTextConsent === false && input.providerConfigured && input.semanticProfileActive,
    situation: "Selection review is unavailable even though everything else is set up",
    cause: "Selection is not allowed to send your text. Everything else is ready.",
    remedy: "Allow it. Nothing is sent until you do, and you can switch it off again at any time.",
    remedyTarget: {
      label: REMEDY_PATH.semanticConsent,
    },
  },
  {
    id: "semantic-provider-unreachable",
    appliesTo: (input) =>
      input.semanticFailureCode === "E_PROVIDER_UNREACHABLE" ||
      input.semanticFailureCode === "E_PROVIDER_RATE_LIMIT" ||
      input.semanticFailureCode === "E_PROVIDER_SERVER",
    situation: "The last Selection review got no answer from the AI provider",
    cause: (input) =>
      input.semanticFailureCode === "E_PROVIDER_RATE_LIMIT"
        ? "The provider answered that it is busy. The request was retried with a spread-out wait and was still refused, so the limit is on the account rather than on this one request."
        : "The provider was not reachable, or answered with an error, for every attempt this review made. Nothing was written to the document.",
    remedy:
      "Review the selection again in a moment. If it keeps failing, test the connection in Settings, AI.",
    remedyTarget: {
      label: `Settings → AI → ${CONTROL_LABEL.aiConnection}`,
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
      label: "Selection → Use current selection → Review selection",
    },
  },
  {
    id: "semantic-apply-failed",
    appliesTo: (input) => input.semanticFailureCode === "E_APPLY_FAILED",
    situation: "An approved revision could not be written to the document",
    cause: "Word stopped before the change was finished, so ToneForge cannot confirm it.",
    remedy:
      "Look for a partly made tracked change, undo it if there is one, then review the selection again.",
    remedyTarget: {
      label: "Selection → Review selection",
    },
  },
  {
    id: "coverage-incomplete",
    appliesTo: (input) => input.coverage !== null && input.coverage.complete === false,
    situation: "There are fewer findings than I expected",
    cause: "Some of the text was not checked, so there may be more findings than you see.",
    remedy:
      "Open What was read, below, to see which parts were missed. Parts marked unsupported cannot be read in this version of Word.",
    remedyTarget: {
      label: "Settings → Help → What was read",
    },
  },
  {
    id: "semantic-review-has-no-selection",
    appliesTo: (input) => input.semanticSelectionCaptured === false,
    situation: "Review selection is greyed out, and pressing Use current selection changes nothing",
    cause:
      "A review works on the text you select, not on the document, and nothing has been read yet, so the button is disabled. Reading the selection is a local Word call and sends nothing; anything else the review needs is reported separately, if it is also missing.",
    remedy:
      "Select the text you want reviewed in Word itself, then press Use current selection on Selection and the text appears above the button.",
    remedyTarget: {
      label: "Selection → Use current selection",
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
      label: "Selection → Use current selection, then narrow the selection in Word",
    },
  },
  {
    id: "semantic-preservation-refused",
    appliesTo: (input) => input.semanticPreservationRefused === true,
    situation: "Apply revision is greyed out on a review that was produced successfully",
    cause:
      "The revision changes something ToneForge protects — a date, a number, a name, or a negation — so it is not offered for writing.",
    remedy:
      "Regenerate the review, or keep the original and edit the passage yourself. The protection cannot be switched off, and nothing has been written to the document either way.",
    remedyTarget: {
      label: "Selection → Regenerate review",
    },
  },
  {
    id: "consistency-review-partial",
    appliesTo: (input) =>
      input.consistency !== null &&
      (input.consistency.complete === false || input.consistency.usedModel === false),
    situation: "Substance did not compare everything",
    cause: (input) => {
      const run = input.consistency;
      if (run === null) return "";
      const parts: string[] = [];
      if (run.usedModel === false) {
        parts.push(
          "No AI model was used, so only dates, figures and similar facts were compared. Conflicts of meaning were not looked for.",
        );
      }
      if (run.complete === false) {
        parts.push(
          `Some comparisons were never made: ${run.limitations.join(" ") || "it is not known which ones."}`,
        );
      }
      return parts.join(" ");
    },
    remedy: (input) => {
      const run = input.consistency;
      if (run === null) return "";
      if (run.usedModel === false && modelBlockedBySettings(input)) {
        return "Connect an AI provider to compare meaning as well. The findings you have stay.";
      }
      if (run.usedModel === false) {
        // A provider is configured and consent is granted, so there is no setting
        // to change. Saying so is the useful half; the other half is that the
        // review still carries a limit, and reading it is what the run offers.
        return "An AI provider is connected and allowed, so no setting explains this. Run Substance again, and read What was checked before you rely on the result.";
      }
      return "Run Substance again if a section was not read. The other limits are fixed and cannot be raised. What was left out is counted under What was checked.";
    },
    remedyTarget: (input) =>
      input.consistency?.usedModel === false && modelBlockedBySettings(input)
        ? { label: REMEDY_PATH.generalProvider }
        : { label: "Full review → Substance → What was checked" },
  },
  {
    id: "decision-role-unbound",
    appliesTo: (input) =>
      input.consistency !== null &&
      input.consistency.unresolved > 0 &&
      input.consistency.decisionParseFailed === false &&
      input.decisionRoleConfigured === false &&
      input.decisionFallbackPolicy === "unresolved",
    situation: "Substance left some conflicts unclear",
    cause:
      "There is no second AI model, so conflicts that could not be settled were left open. The other findings are complete.",
    remedy: "Add a second model, or let the first model settle them, in Settings, AI.",
    remedyTarget: {
      label: REMEDY_PATH.decisionProvider,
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
    situation: "Substance asked the first model and some conflicts are still unclear",
    cause:
      "There is no second AI model, so the first one was asked, and it could not settle them all.",
    remedy: "Add a second model in Settings, AI.",
    remedyTarget: {
      label: REMEDY_PATH.decisionProvider,
    },
  },
  {
    id: "decision-parse-failed",
    appliesTo: (input) =>
      input.consistency !== null && input.consistency.decisionParseFailed === true,
    situation: "The second model's answers could not be read",
    cause:
      "The second model did not answer in the form ToneForge asked for, so its answers were not used. This is not a fault in the document.",
    remedy:
      "Choose a different second model, or run Substance again. The other findings are not affected.",
    remedyTarget: {
      label: REMEDY_PATH.decisionModel,
    },
  },
  {
    id: "context-menu-api-absent",
    appliesTo: (input) => input.contextMenuApi === false,
    situation: "ToneForge does not appear in the right-click menu",
    cause:
      "This version of Word does not let ToneForge add to the right-click menu. The same actions are on the ribbon.",
    remedy: "Use the ribbon instead. No setting in ToneForge changes this.",
    remedyTarget: {
      label: "ToneForge ribbon tab → Selection",
    },
  },
  {
    id: "semantic-ranged-replace-unsupported",
    appliesTo: (input) => input.rangedReplacementSupported === false,
    situation: "Part of a paragraph cannot be changed, although a whole paragraph can",
    cause: "This version of Word can only replace a whole paragraph.",
    remedy: "Select the whole paragraph and review it again. No setting in ToneForge changes this.",
    remedyTarget: {
      label: "Selection → Use current selection, then select the whole paragraph in Word",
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
