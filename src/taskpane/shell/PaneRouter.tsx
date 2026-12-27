import React, { useEffect, useRef, useState } from "react";
import { toAnalysisCapabilities, type WordCapabilities } from "../../word/capabilityProbe";
import { subscribeToHostMoves } from "../../word/selectionWatcher";
import { UNPROBED_CAPABILITIES } from "../../word/unprobedCapabilities";
import {
  createGovernanceProfile,
  type GovernanceProfile,
} from "../../core/domain/GovernanceProfile";
import { createDocumentObserver, type DocumentObserverStatus } from "../../word/documentObserver";
import { isTrackedEditingEnabled, prepareReformatHost } from "../../reformat";
import {
  consumeTaskpaneTarget,
  subscribeToTaskpaneTarget,
  type TaskpaneNavigation,
} from "../../shared/office/taskpaneNavigation";
import { reportHostMoved, resetFindingNavigation } from "../findingNavigation";
import { acceptBlockerReason } from "../reviewGate";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { usePersistedState } from "../state/usePersistedState";
import { usePageNavigation, type PageNavigation } from "../usePageNavigation";
import { placeOf, routeLabel, type TaskPaneDestination } from "../routes";
import { deriveAnnouncement } from "../state/announcement";
import {
  AnnouncementProvider,
  useRouteStatusAnnouncement,
  useShellAnnouncement,
  useShellAnnouncer,
} from "./announcementContext";
import { hostReadinessMessage } from "../settings/applyReadiness";
import type { StyleProfile, StyleProfileSchema } from "../../core/domain/StyleProfile";
import type { PersistedState } from "../../core/state/persistence";

import { WorkspaceStoreProvider, useWorkspaceContext } from "../workspace/WorkspaceStoreProvider";
import PanePages from "./PanePages";

function isWorkspacePage(page: TaskPaneDestination): boolean {
  return placeOf(page).key === "full-review";
}

type PanePage = TaskPaneDestination;

/**
 * Which page this pane opens on.
 *
 * **One pane, more than one page.** Microsoft documents that commands sharing a
 * `<TaskpaneId>` keep "the pane container open but the contents... replaced with
 * the corresponding Action `SourceLocation`" — so `taskpane.html` and
 * `semantic.html` are two **pages of one pane**, not two panes.
 *
 * This prop is the whole of the context menu's navigation. A task pane command
 * runs no JavaScript of ours, so there is nothing that could tell an open pane
 * where to go; the page it loads is the instruction. (ADR-0109, on ADR-0107.)
 */
export type PaneInitialPage = PanePage;

export function resolveGovernanceProfile(
  state: PersistedState,
  profile: ReturnType<(typeof StyleProfileSchema)["parse"]>,
): GovernanceProfile {
  const storedProfileId = [state.activeGovernanceProfileId, state.activeProfileId, profile.id].find(
    (id): id is string => id !== null && state.governanceProfiles[id] !== undefined,
  );

  return (
    (storedProfileId === undefined ? undefined : state.governanceProfiles[storedProfileId]) ??
    createGovernanceProfile(profile)
  );
}

/**
 * The app shell, which renders with or without a profile.
 *
 * **Why this is not a gate.** A user must be able to read what they are agreeing
 * to, and create a blank profile, before any profile exists. Checking against a
 * house style still needs one, which Full review states with a link.
 */
export interface PaneRouterProps {
  /** The page this pane opens on. Defaults to Full review. */
  initialPage?: PaneInitialPage;
}

interface PaneShellProps {
  navigation: PageNavigation;
  /** When the profile page last saved, kept while the shells swap. */
  profileSavedAt: string | null;
  onProfileSaved: (at: string | null) => void;
}

interface TaskpaneArrivalCallbacks {
  onFindings?: () => void;
  onScan?: () => void;
}

/**
 * Consume and subscribe to command arrival instructions, once per pane shell.
 *
 * Both profile states share this hook so an instruction is consumed exactly
 * once and cannot stay in storage to replay when a profile is created. The
 * mapping is intentionally in one place: a second copy is how the old
 * `governance` target became unhandled.
 */
function useTaskpaneArrival(
  navigate: (destination: PanePage) => void,
  callbacks: TaskpaneArrivalCallbacks = {},
): TaskpaneNavigation | null {
  const [arrival, setArrival] = useState<TaskpaneNavigation | null>(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    function applyArrival(request: TaskpaneNavigation): void {
      setArrival(request);
      switch (request.target) {
        case "debugging":
          navigateRef.current("troubleshooting");
          return;
        /*
         * One command, and it opens Review — not Style.
         *
         * The command reads the selection on arrival, and a selection has no
         * meaning on the style page: the whole reason to arrive from the context
         * menu is to review *this text*, so opening the editor that learns a
         * voice would throw away the gesture that brought the user here.
         */
        case "semantic-review":
          navigateRef.current("semantic-review");
          return;
        case "profile":
          navigateRef.current("profile");
          return;
        case "governance-policy":
          navigateRef.current("governance-policy");
          return;
        case "ai-review":
          navigateRef.current("consistency");
          return;
        case "findings":
          navigateRef.current("workspace");
          callbacksRef.current.onFindings?.();
          break;
        case "review":
          navigateRef.current("workspace");
          break;
      }
      /*
       * "Scan Now" carries its action with it. Opening the review page and
       * stopping there meant a user who pressed a button labelled "Scan Now" got
       * a page and had to press Scan a second time.
       */
      if (request.action === "scan") {
        callbacksRef.current.onScan?.();
      }
    }

    /*
     * Whatever opened the pane, acted on now.
     *
     * A command that was pressed before the pane loaded left its instruction in
     * storage, and this is the only thing that ever read it.
     */
    const pending = consumeTaskpaneTarget();
    if (pending !== null) applyArrival(pending);

    /*
     * And a command pressed while the pane is already open.
     *
     * Consumed only on mount before, so a ribbon or context-menu command used
     * after the pane had loaded wrote its instruction and nothing read it — the
     * button did nothing, silently, and the next mount picked up a stale
     * instruction from whenever the user happened to reopen the pane. The
     * commands run in a different document, which is the case `storage` events
     * exist for.
     */
    return subscribeToTaskpaneTarget(applyArrival);
  }, []);

  return arrival;
}

export default function PaneRouter({
  initialPage = "workspace",
}: PaneRouterProps): React.ReactNode {
  // Derived from the store, not snapshotted once at mount: a publish/activate
  // must swap the review to the new revision without a task-pane reload.
  const persisted = usePersistedState();
  const activeProfile = selectActiveProfile(persisted);
  // Held above both shells: saving the first profile swaps them, and must not
  // move the user off the page they are on.
  const navigation = usePageNavigation(initialPage);
  const [profileSavedAt, setProfileSavedAt] = useState<string | null>(null);
  useEffect(() => {
    if (navigation.page !== "profile") setProfileSavedAt(null);
  }, [navigation.page]);
  const shell = { navigation, profileSavedAt, onProfileSaved: setProfileSavedAt };

  // The host can move the selection at any moment. Keeping this subscription at
  // the router level keeps the navigation guard truthful across both shells and
  // lets a pane teardown abandon any in-flight jump.
  useEffect(() => {
    let active = true;
    let dispose: (() => Promise<void>) | null = null;
    void subscribeToHostMoves(reportHostMoved).then((unsubscribe) => {
      if (active) dispose = unsubscribe;
      else void unsubscribe();
    });
    return () => {
      active = false;
      void dispose?.();
      resetFindingNavigation();
    };
  }, []);

  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        {!activeProfile ? (
          <PaneShellWithoutProfile {...shell} />
        ) : (
          <PaneShellWithProfile activeProfile={activeProfile} {...shell} />
        )}
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}

/**
 * The app with no style profile. Every page is reachable; Full review checks the document
 * against itself and offers a profile.
 */
function PaneShellWithoutProfile({ navigation, ...saved }: PaneShellProps): React.ReactNode {
  const { page, navigate } = navigation;
  const { requestScan } = useWorkspaceContext();
  const arrival = useTaskpaneArrival(navigate, { onScan: requestScan });
  useRouteStatusAnnouncement(routeLabel(page));
  useEffect(() => () => resetFindingNavigation(), [page]);
  return <PanePages navigation={navigation} profile={null} arrival={arrival} {...saved} />;
}

function PaneShellWithProfile({
  activeProfile,
  navigation,
  profileSavedAt,
  onProfileSaved,
}: PaneShellProps & { activeProfile: StyleProfile }): React.ReactNode {
  const [caps, setCaps] = useState<WordCapabilities | null>(null);
  // Persisted state is read through the store, not `loadState()`, so a consent
  // toggle or provider connection saved in Settings is visible here in the same
  // render pass rather than after the user navigates away and back.
  const persisted = usePersistedState();
  const { requestScan, signalContentChange } = useWorkspaceContext();
  /**
   * Whether the pane watches the document on its own.
   *
   * Turning it off stops the automatic scans, not a scan on demand.
   */
  const autoScan = persisted.settings.autoScan;
  const activeGovernanceProfile = resolveGovernanceProfile(persisted, activeProfile);
  const { page, navigate } = navigation;
  useRouteStatusAnnouncement(routeLabel(page));
  useEffect(() => () => resetFindingNavigation(), [page]);
  const [status, setStatus] = useState<DocumentObserverStatus | null>(null);
  const onWorkspace = isWorkspacePage(page);
  const onWorkspaceRef = useRef(onWorkspace);
  onWorkspaceRef.current = onWorkspace;
  const observerRef = useRef<ReturnType<typeof createDocumentObserver> | null>(null);
  /*
   * The verdict comes from the deterministic projection, not the shared report.
   *
   * `CoverageReport.complete` says whether *acquisition* read everything, which
   * is a different question from whether the *review* examined everything: the
   * shared report has no requested-versus-examined list, and a body-only scan
   * with a perfect acquisition reads as complete in it. Spec §9 asks about the
   * review, and §27 gate 12 is a gate on the claim the user reads.
   */
  const coverageIncomplete =
    status?.deterministicCoverage !== null &&
    status?.deterministicCoverage !== undefined &&
    !status.deterministicCoverage.complete;
  /*
   * The scopes a blocker names, shown again outside the collapsible banner.
   *
   * Not a filter on the findings list: a mandatory scope that was not examined
   * has, by definition, no findings, so there is nothing in the list to filter to.
   * What the reader needs is the reason, which the banner already carries — and
   * this repeat exists so a collapsed banner never hides it.
   *
   * Derived from the current coverage report rather than stored, so it cannot
   * name a blocker the latest scan has resolved.
   */
  const remainingScopes = [
    ...new Set((status?.deterministicCoverage?.blockers ?? []).map((blocker) => blocker.scope)),
  ];
  /*
   * Why Accept is unavailable, in one sentence, for Troubleshooting.
   *
   * Each condition is a distinct blocker with a distinct remedy, so the reason
   * names one of them rather than merging them. The gate lives in
   * `reviewGate.ts` beside the other review decisions, so the panel and the
   * gate cannot say two different things about the same refusal.
   */
  const acceptBlocker = acceptBlockerReason({
    coverageIncomplete,
    remainingScopes,
    refreshingAfterApply: false,
  });
  /** One live region for the pane; `deriveAnnouncement` picks the sentence. */
  const announcement = useShellAnnouncement();
  const announceOwned = useShellAnnouncer();
  const activeProfileKey = `${activeProfile.id}:${activeProfile.revision}`;
  /**
   * One host verdict, computed once and read by the banner, the announcement,
   * and the Apply gate alike.
   *
   * Declared here rather than beside the render that shows it, because the
   * announcement effect below needs it and cannot be placed after a conditional
   * return. Three surfaces that each decided readiness separately is how a
   * disabled control and a refusing gate end up disagreeing.
   */
  const hostReadiness = hostReadinessMessage({
    trackedEditingEnabled: isTrackedEditingEnabled(),
    capabilities: caps,
  });
  const hostBlocker = hostReadiness.verdict === "blocked" ? hostReadiness.message : null;

  useEffect(() => {
    void prepareReformatHost()
      .then(setCaps)
      .catch(() => setCaps(null));
  }, []);

  // What the observer said about another profile is not about this one.
  useEffect(() => setStatus(null), [activeProfile.id]);

  useEffect(() => {
    const observer = createDocumentObserver({
      // No `debounceMs`: the observer's own default is the single place this is
      // decided, and a second copy here is one more number to forget to change.
      onStatus: (nextStatus) => {
        setStatus(nextStatus);
      },
      profile: activeProfile,
      policy: activeGovernanceProfile,
      capabilities: caps === null ? UNPROBED_CAPABILITIES : toAnalysisCapabilities(caps),
    });
    observerRef.current = observer;
    // The workspace runs its own review, so the observer only reports changes.
    if (onWorkspaceRef.current) observer.setReviewSuspended(signalContentChange);
    /*
     * With auto-scan off the pane keeps the observer, so it can still scan on
     * demand, and simply does not subscribe to document events.
     */
    if (autoScan) observer.startObserver();
    return () => {
      observer.stopObserver();
      observerRef.current = null;
    };
    // `autoScan` is a dependency, not a captured value: toggling the setting
    // while the pane is open has to take effect, and without it this effect
    // would never re-run.
  }, [activeProfileKey, activeGovernanceProfile.version, caps, autoScan]);

  useEffect(() => {
    observerRef.current?.setReviewSuspended(onWorkspace ? signalContentChange : null);
  }, [onWorkspace, signalContentChange]);

  /*
   * The instruction that arrived with the pane, held so the page that owns the
   * action can read it. Consuming it once here and passing it down keeps the
   * single-consumption guarantee in one place: an effect inside the Semantic
   * page that re-read storage would fire again every time the user navigated
   * back to it.
   */
  const arrival = useTaskpaneArrival(navigate, {
    onScan: () => {
      observerRef.current?.onDocumentChanged();
      requestScan();
    },
  });

  /*
   * The observer owns `finding.status`; the pane no longer writes reviewed
   * state back onto it. Applying a finding goes through the review gate, so
   * the two owners do not have to be reconciled. Earlier revisions matched on
   * the fingerprint, which is the identity of a rule, and reviewed every
   * occurrence of that rule at once.
   */

  /**
   * Announce the settled state, and only when it actually changed.
   *
   * The observer re-emits on every scan, so without the ref guard the same
   * "Scan complete" sentence would be re-announced on each emission and a
   * screen reader would repeat it for a document nobody changed. Declared above
   * the early return with the rest of the hooks, for the reason the other
   * pre-return declarations give.
   */
  const lastAnnounced = useRef<string | null>(null);
  useEffect(() => {
    const sentence = deriveAnnouncement({
      scanPhase: status?.phase ?? "notStarted",
      findingCount: status?.findings.length ?? 0,
      error: status?.error ?? null,
      applyMessage: null,
      // A blocked host is announced through the same region. It is a state, not
      // a burst, so it is only spoken when it actually changes. The consistency
      // review's progress and results announce from its own page through the
      // same shell controller; reading them here would speak from a tab the user
      // is not on.
      reviewMessage: hostBlocker,
      hostUnavailable: status?.hostUnavailable ?? false,
    });
    if (sentence === lastAnnounced.current) return;
    // A first save mounts this shell. "Profile saved." is spoken first; the
    // standing host message, also in the banner, waits until the page is left.
    if (profileSavedAt !== null && sentence !== null && sentence === hostBlocker) return;
    lastAnnounced.current = sentence;
    if (sentence === null) announcement.clear();
    else announceOwned(sentence);
  }, [status, hostBlocker, profileSavedAt, announcement, announceOwned]);

  return (
    <PanePages
      navigation={navigation}
      profile={activeProfile}
      arrival={arrival}
      profileSavedAt={profileSavedAt}
      onProfileSaved={onProfileSaved}
      capabilities={caps}
      status={status}
      acceptBlocker={acceptBlocker}
    />
  );
}
