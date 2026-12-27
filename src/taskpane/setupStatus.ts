/**
 * Setup status — what is ready, and what each missing piece is actually
 * preventing.
 *
 * This exists because the first-run experience used to answer the question "may
 * the user do anything?" rather than "what may they not do yet?". A page that
 * locks the whole pane until a profile exists is a worse answer than a page that
 * says "scanning is unavailable until you create a deterministic style profile,
 * and here is the button" — because the second one is still true when the user
 * also wants to read the AI consent, look at Troubleshooting, or set the theme.
 *
 * Two rules shape the shape of this module:
 *
 * 1. **A warning is not a capability grant.** Every entry says what is
 *    *unavailable*, never what becomes available. "Scanning and applying are
 *    unavailable" is a fact; "you can now scan" is a claim the module cannot
 *    make, because whether a gate opens is the gate's decision, not this one's.
 * 2. **Absence of a provider never blocks deterministic work.** The deterministic
 *    engine calls no model, so a missing provider blocks exactly the AI surfaces
 *    and nothing else. Claiming otherwise would teach users that the tool is
 *    broken when it is not.
 *
 * Pure: state in, description out. No React, no Office, no storage, so every
 * statement this makes can be pinned by a test without a host.
 */

import type { PersistedState } from "../core/state/persistence";
import { selectActiveProfile } from "../core/state/profileSelectors";
import { isGeneralRoleConfigured } from "./settings/providerComposition";
import { REMEDY_PATH } from "../shared/utils/controlLabels";

/** One thing the user can set up, and what its absence costs. */
export interface SetupItem {
  id: SetupItemId;
  /** The label the user reads, matching the page and control it points at. */
  label: string;
  ready: boolean;
  /**
   * What is unavailable until this is set up, in one sentence.
   *
   * `null` when ready. Never a promise of what becomes available: see rule 1
   * above.
   */
  blocked: string | null;
  /** Where the user goes to fix it. Named by destination, not by a URL. */
  destination: SetupDestination;
  /** The control on that page, by its on-screen label. */
  control: string;
}

export type SetupItemId = "deterministicProfile" | "semanticProfile" | "llmProvider";

/**
 * Where a blocked setup item sends the user.
 *
 * `semantic-style`, not `semantic-review`, because this item is about *creating*
 * a profile and the only control that creates one lives on the style page. It
 * used to say `semantic`, which is the same class of defect this file's
 * neighbouring rename already caused elsewhere: a destination whose name does
 * not name the page it opens, and therefore an arrival mapping that quietly
 * stops matching. P10 splits the capability this item gates; the destination
 * itself is settled here.
 */
export type SetupDestination = "profile" | "semantic-style" | "llm-settings";

export interface SetupStatus {
  items: readonly SetupItem[];
  /** True when nothing is outstanding. Drives the Home page's own framing. */
  complete: boolean;
  /**
   * True when a deterministic profile is missing, which is the one prerequisite
   * that gates whole capabilities rather than individual surfaces.
   */
  blocksScanning: boolean;
}

/**
 * Build the checklist from persisted state.
 *
 * `providerUsable` is injected rather than derived here so this module stays free
 * of provider construction — the caller already has the answer, and a second
 * derivation would be a second thing that can disagree about whether a provider
 * is configured.
 */
export function setupStatus(state: PersistedState, providerUsable: boolean): SetupStatus {
  const deterministicReady = selectActiveProfile(state) !== null;
  const semanticReady = selectActiveProfile(state, "semantic") !== null;

  const items: SetupItem[] = [
    {
      id: "deterministicProfile",
      label: "Style profile",
      ready: deterministicReady,
      blocked: deterministicReady
        ? null
        : "Style checks consistency only until a style profile exists.",
      destination: "profile",
      control: "Profile → Style → Add a profile",
    },
    {
      id: "semanticProfile",
      label: "Tone profile",
      ready: semanticReady,
      blocked: semanticReady ? null : "Tone review needs a tone profile; create or learn one.",
      destination: "semantic-style",
      control: "Profile → Tone → Create empty profile",
    },
    {
      id: "llmProvider",
      label: "AI provider",
      ready: providerUsable,
      blocked: providerUsable
        ? null
        : "Tone and Substance reviews are unavailable until an AI provider is connected.",
      destination: "llm-settings",
      control: REMEDY_PATH.generalProvider,
    },
  ];

  return {
    items,
    complete: items.every((item) => item.ready),
    blocksScanning: !deterministicReady,
  };
}

/**
 * Convenience wrapper that reads provider availability the same way the
 * capability gates do.
 *
 * `isGeneralRoleConfigured`, not `isRemoteProviderConfigured`: the pane's
 * connect path writes a role binding and a connection and never touches the
 * legacy `settings.llmProvider`, which stays `"mock"`. Reading only that field
 * reported a working connection as missing, so Home and the LLM-settings header
 * contradicted the role cards and the review gates that had already opened. The
 * role-aware check falls back to the legacy field only when no general binding
 * exists, so a pre-v15 store keeps working.
 */
export function setupStatusFromState(state: PersistedState): SetupStatus {
  return setupStatus(state, isGeneralRoleConfigured(state));
}

/**
 * Whether a capability is currently available, given the checklist.
 *
 * Expressed as named capabilities rather than as "is the checklist complete",
 * because the three items gate different things. A user with no provider can
 * still scan and apply; a user with no semantic profile can still do everything
 * except review semantically. Collapsing that to one boolean is what produced a first run
 * that felt entirely switched off.
 */
/**
 * **Two semantic capabilities, not one.**
 *
 * `semanticRewrite` claimed only a semantic profile, which is how a rewrite
 * button could be enabled with no provider to ask and no consent to send with —
 * the button was enabled, and pressing it produced a refusal on a different
 * page. Splitting them says the two real facts:
 *
 * - `semanticStyleLearning` needs a provider and consent, because learning runs
 *   a model over the sample. It does **not** need a profile: that is the thing
 *   it produces.
 * - `semanticReview` needs all three, because a review sends the user's own
 *   paragraph to a model and measures the answer against a voice.
 *
 * The consent item is not in the checklist. It is deliberately not a `SetupItem`,
 * because a user who has declined is not in a broken setup — they are using the
 * product with a decision made — and a checklist row that says "not set up" for a
 * declined permission is a claim about their configuration that is false.
 */
export type Capability =
  | "scan"
  | "apply"
  | "consistencyReview"
  | "semanticStyleLearning"
  | "semanticReview"
  | "governancePolicy";

/**
 * A list rather than one item, because a capability can need more than one thing.
 *
 * One id per capability could not express the consistency review's two real
 * prerequisites, and naming only the deterministic profile reported it available
 * with no provider — which is the configuration in which the run fails.
 */
const CAPABILITY_ITEMS: Readonly<Record<Capability, readonly SetupItemId[]>> = {
  scan: ["deterministicProfile"],
  apply: ["deterministicProfile"],
  // The consistency engine compares the document against itself. It needs a
  // deterministic profile for the governing policy and a provider for
  // adjudication, so both are real prerequisites rather than assumed ones.
  consistencyReview: ["deterministicProfile", "llmProvider"],
  // Provider first: a user with no provider cannot learn a style at all, and a
  // style with no provider behind it is a hand-written profile, which the
  // "Create empty profile" control already offers.
  semanticStyleLearning: ["llmProvider"],
  semanticReview: ["semanticProfile", "llmProvider"],
  governancePolicy: ["deterministicProfile"],
};

export function capabilityAvailable(
  status: SetupStatus,
  capability: Capability,
): { available: boolean; reason: string | null } {
  // The first unmet prerequisite, in the declared order, so the refusal names one
  // concrete thing rather than every thing at once.
  const unmet = CAPABILITY_ITEMS[capability]
    .map((id) => status.items.find((item) => item.id === id))
    .find((item) => item !== undefined && !item.ready);
  if (unmet === undefined || unmet.ready) return { available: true, reason: null };
  return { available: false, reason: unmet.blocked };
}

/** The unready setup items that block one action, in prerequisite order. */
export function setupBlockers(status: SetupStatus, capability: Capability): readonly SetupItem[] {
  return CAPABILITY_ITEMS[capability]
    .map((id) => status.items.find((item) => item.id === id))
    .filter((item): item is SetupItem => item !== undefined && !item.ready);
}
