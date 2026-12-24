import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { toAnalysisCapabilities, type WordCapabilities } from "../../word/capabilityProbe";
import { subscribeToHostMoves } from "../../word/selectionWatcher";
import type { AnalysisCapabilities } from "../../analysis/analysisContext";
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
import DebuggingPanel from "../components/DebuggingPanel";
import AppHeader from "./AppHeader";
import {
  AppShell,
  PaneHeader,
  reviewHeaderMarkers,
  styleHeaderMarkers,
  semanticReviewHeaderMarkers,
  consistencyHeaderMarkers,
  governanceHeaderMarkers,
  scanPhaseStatus,
  type PaneHeaderProps,
  type PaneMarker,
} from "../shell";
import { LoadingState } from "../components/common/LoadingState";
import type { ConsistencyReport } from "../../analysis/consistency";
import { reportHostMoved, resetFindingNavigation } from "../findingNavigation";
import { acceptBlockerReason } from "../reviewGate";
import type { OpenFindingsSummary } from "../findingsSummary";
import { setupStatusFromState, type SetupStatus } from "../setupStatus";
import { applyProfileAdoptionPatch } from "../../core/state/profileAdoption";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { usePersistedState } from "../state/usePersistedState";
import { usePageNavigation } from "../usePageNavigation";
import { routeLabel, type TaskPaneDestination } from "../routes";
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

const LlmSettings = lazy(() => import("../pages/LlmSettings"));
const GeneralSettings = lazy(() => import("../pages/GeneralSettings"));
const DeterministicStyle = lazy(() => import("../pages/DeterministicStyle"));
const GovernancePolicy = lazy(() => import("../pages/GovernancePolicy"));
const SemanticReview = lazy(() => import("../pages/SemanticReview"));
const SemanticStyle = lazy(() => import("../pages/SemanticStyle"));
const Home = lazy(() => import("../pages/Home"));
const WorkspaceRoute = lazy(() => import("../workspace/WorkspaceRoute"));
import type { HomeState } from "../pages/homeState";
import { WorkspaceStoreProvider, useWorkspaceContext } from "../workspace/WorkspaceStoreProvider";

/**
 * What the pane knows about the host before the probe has answered.
 *
 * Every flag false is the only honest answer here: nothing has been probed, so
 * no capability may be claimed. It is a single shared constant because the
 * alternative — an inline literal at each call site — is how two copies of the
 * same claim drifted apart, one of which then described a Word host that serves
 * every one of these as supporting nothing.
 */
const UNPROBED_CAPABILITIES: AnalysisCapabilities = {
  supportsInsertText: false,
  supportsReplaceText: false,
  supportsInsertParagraph: false,
  supportsInsertBreak: false,
  supportsStyles: false,
  supportsParagraphFormat: false,
  supportsCharacterFormat: false,
  supportsResetCharacterFormatting: false,
  supportsListLevel: false,
  supportsRevisions: false,
  supportsSelection: false,
  supportsRangedReplacement: false,
  supportsParagraphResolution: false,
  supportsHighlight: false,
  supportsContextMenuApi: false,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  hostName: "unknown",
  hostVersion: null,
};

/**
 * The pane's pages. `landing` and `review` are the two that used to be one
 * destination called `home`, which meant the setup checklist and the findings
 * list were the same page and the first run could only show one of them.
 */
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
 * **Why this is not a gate.** With no active profile this used to return a
 * `NoProfileSetup` component whose `navigate` collapsed every destination except
 * Settings, Troubleshooting, and home back to home â€” where home *was* the profile
 * editor. The header's other items were therefore visible and inert, and the
 * only way to reach the AI consent, the theme control, or the Semantic tab was
 * to create a profile first. That is a worse first run than an honest one: the
 * user cannot read what they are agreeing to before agreeing to it, and a user
 * whose document is too short to sample had no way to create the blank profile
 * that would unblock them.
 *
 * The prerequisite is unchanged and still enforced â€” scanning and applying need a
 * deterministic profile â€” but it is now stated on the Home page as a warning
 * with a link, rather than enforced by making half the app unreachable.
 */
/** The consistency projection Troubleshooting reads, shared by both shells. */
function consistencyPanelSummary(result: ConsistencyReport | null) {
  if (result === null) return null;
  return {
    usedModel: result.usedModel,
    complete: result.coverage.complete,
    limitations: result.coverage.limitations,
    unresolved: result.coverage.unresolved,
    decisionParseFailed: result.coverage.decisionParseFailed,
  };
}

/** The governance markers for the active stored policy, or the house default. */
function governanceMarkersFromState(state: PersistedState): PaneMarker[] {
  const id = state.activeGovernanceProfileId;
  const stored = id === null ? undefined : state.governanceProfiles[id];
  return governanceHeaderMarkers({
    profileName: stored === undefined ? null : "Authored policy",
    policyRevision: stored === undefined ? null : stored.version,
    protectedRangeCount: stored?.protection.userLockedRanges.length ?? 0,
  });
}

/** Everything the pane header reads, gathered from state the pane holds. */
interface PaneHeaderData {
  page: TaskPaneDestination;
  setup: SetupStatus;
  profile: { name: string; revision: number } | null;
  semanticProfile: { name: string; revision: number } | null;
  observerStatus: DocumentObserverStatus | null;
  openSummary: OpenFindingsSummary | null;
  governanceMarkers: readonly PaneMarker[];
  trackedEditingEnabled: boolean;
  selectionChars: number | null;
  consistencyRan: boolean;
  consistencyComplete: boolean;
}

/**
 * Build the pane header for a destination (ADR-0138).
 *
 * One builder, called with state the pane already holds, so the header and
 * the page body cannot disagree: both read the same `observerStatus`,
 * `openSummary`, and profile. The title is `routeLabel(page)`, the same source
 * the drawer and the ribbon read, so the heading cannot drift from them.
 *
 * The switch is exhaustive over `TaskPaneDestination` on purpose: a new
 * destination must pick a header level here, which is how the routing invariant
 * (ADR-0102) stays true for the header too.
 */
function buildPaneHeader(data: PaneHeaderData): React.ReactNode {
  const { page } = data;
  const title = routeLabel(page);
  const providerConfigured =
    data.setup.items.find((item) => item.id === "llmProvider")?.ready ?? false;

  switch (page) {
    case "landing": {
      const markers: PaneMarker[] = [
        {
          key: "deterministic",
          label: "Deterministic style",
          value:
            data.profile === null ? "None yet" : `${data.profile.name} · r${data.profile.revision}`,
          tone: "neutral",
          title: data.profile === null ? "No deterministic style profile exists yet." : undefined,
        },
        {
          key: "semantic",
          label: "Semantic style",
          value:
            data.semanticProfile === null
              ? "None yet"
              : `${data.semanticProfile.name} · r${data.semanticProfile.revision}`,
          tone: "neutral",
          title:
            data.semanticProfile === null ? "No semantic style profile exists yet." : undefined,
        },
      ];
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Ready" : "Incomplete",
            title: data.setup.complete
              ? "Setup complete: style, semantic style, and provider are ready."
              : "Setup incomplete: a style, semantic style, or provider is missing.",
          }}
          markers={markers}
        />
      );
    }
    case "review": {
      const observer = data.observerStatus;
      return (
        <PaneHeader
          title={title}
          status={{
            label: observer === null ? "Not checked" : scanPhaseStatus(observer.phase),
            title:
              observer === null
                ? "The document has not been scanned yet."
                : `The last scan is ${scanPhaseStatus(observer.phase).toLowerCase()}.`,
          }}
          markers={reviewHeaderMarkers({
            profileName: data.profile?.name ?? null,
            profileRevision: data.profile?.revision ?? null,
            lastScan: observer?.lastScan ?? null,
            examinedScopes: observer?.deterministicCoverage?.examinedScopes ?? [],
            phase: observer?.phase ?? "notStarted",
            stale: observer?.stale ?? false,
            hostUnavailable: observer?.hostUnavailable ?? false,
            findingCount: data.openSummary?.total ?? 0,
            errorCount: data.openSummary?.mandatory ?? 0,
            warningCount: data.openSummary?.advisory ?? 0,
            coverageComplete: observer?.deterministicCoverage?.complete ?? false,
          })}
        />
      );
    }
    case "semantic-review":
      return (
        <PaneHeader
          title={title}
          markers={semanticReviewHeaderMarkers({
            styleName: data.semanticProfile?.name ?? null,
            styleRevision: data.semanticProfile?.revision ?? null,
            selectionChars: data.selectionChars,
            providerConfigured,
          })}
        />
      );
    case "workspace":
    case "tone":
    case "consistency":
      return (
        <PaneHeader
          title={title}
          markers={consistencyHeaderMarkers({
            ran: data.consistencyRan,
            complete: data.consistencyComplete,
            providerConfigured,
          })}
        />
      );
    case "profile":
      return (
        <PaneHeader
          title={title}
          markers={styleHeaderMarkers({
            profileName: data.profile?.name ?? null,
            profileRevision: data.profile?.revision ?? null,
            hasDraft: false,
          })}
        />
      );
    case "semantic-style":
      return (
        <PaneHeader
          title={title}
          markers={styleHeaderMarkers({
            profileName: data.semanticProfile?.name ?? null,
            profileRevision: data.semanticProfile?.revision ?? null,
            hasDraft: false,
          })}
        />
      );
    case "governance-policy":
      return <PaneHeader title={title} markers={data.governanceMarkers} />;
    case "llm-settings": {
      const blocked = data.setup.items.find((item) => item.id === "llmProvider")?.blocked ?? null;
      return (
        <PaneHeader
          title={title}
          status={{
            label: providerConfigured ? "Ready" : "Unavailable",
            title: providerConfigured
              ? "An AI provider is connected."
              : "No AI provider is connected. Semantic Review and the consistency check are unavailable.",
          }}
          warning={
            blocked === null
              ? null
              : { tone: "warning", title: "No provider connected", body: blocked }
          }
        />
      );
    }
    case "general-settings": {
      const blockedProfile =
        data.setup.items.find((item) => item.id === "deterministicProfile")?.blocked ?? null;
      const warning: PaneHeaderProps["warning"] = !data.trackedEditingEnabled
        ? {
            tone: "warning",
            title: "Tracked editing is off",
            body: hostReadinessMessage({
              trackedEditingEnabled: false,
              capabilities: null,
            }).message,
          }
        : blockedProfile === null
          ? null
          : { tone: "warning", title: "No deterministic style profile", body: blockedProfile };
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Ready" : "Incomplete",
            title: data.setup.complete
              ? "Setup complete: style, semantic style, and provider are ready."
              : "Setup incomplete: a style, semantic style, or provider is missing.",
          }}
          warning={warning}
        />
      );
    }
    case "troubleshooting": {
      const openItems = data.setup.items.filter((item) => !item.ready);
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Complete" : "Incomplete",
            title: data.setup.complete
              ? "Every setup item is ready."
              : `${openItems.length} setup item${openItems.length === 1 ? "" : "s"} still to set up: ${openItems
                  .map((item) => item.label)
                  .join(", ")}.`,
          }}
          warning={
            openItems.length === 0
              ? null
              : {
                  tone: "warning",
                  title: "Setup is incomplete",
                  body: `${openItems.length} item${openItems.length === 1 ? "" : "s"} still to set up: ${openItems
                    .map((item) => item.label)
                    .join(", ")}.`,
                }
          }
        />
      );
    }
  }
}

export interface PaneRouterProps {
  /** The page this pane opens on. Defaults to the landing page. */
  initialPage?: PaneInitialPage;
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
          navigateRef.current("review");
          callbacksRef.current.onFindings?.();
          break;
        case "review":
          navigateRef.current("review");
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

export default function PaneRouter({ initialPage = "landing" }: PaneRouterProps): React.ReactNode {
  // Derived from the store, not snapshotted once at mount: a publish/activate
  // must swap the review to the new revision without a task-pane reload.
  const persisted = usePersistedState();
  const activeProfile = selectActiveProfile(persisted);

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
          <PaneShellWithoutProfile activeProfile={activeProfile} initialPage={initialPage} />
        ) : (
          <PaneShellWithProfile
            key={activeProfile.id}
            activeProfile={activeProfile}
            initialPage={initialPage}
          />
        )}
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}

/**
 * The app with no deterministic profile.
 *
 * Every destination is reachable, and each renders its own state rather than
 * being redirected. What the missing profile removes is stated, once, on the
 * Home page, with a link to the control that resolves it.
 *
 * `activeProfile` is passed through rather than resolved again; the parent derives
 * it from the store and swaps this component for the profiled shell the moment a
 * profile is created.
 */
function PaneShellWithoutProfile({
  activeProfile,
  initialPage,
}: {
  activeProfile: StyleProfile | null;
  initialPage: PaneInitialPage;
}): React.ReactNode {
  const { page, navigate, parent, goToParent } = usePageNavigation(initialPage);
  const arrival = useTaskpaneArrival(navigate);
  const persisted = usePersistedState();
  const { consistencyResult } = useWorkspaceContext();
  useRouteStatusAnnouncement(routeLabel(page));
  useEffect(() => () => resetFindingNavigation(), [page]);
  const status = setupStatusFromState(persisted);
  const semanticProfileRecord = selectActiveProfile(persisted, "semantic");
  const semanticProfileSummary =
    semanticProfileRecord === null
      ? null
      : { name: semanticProfileRecord.name, revision: semanticProfileRecord.revision };

  const header = (
    <AppHeader
      activePage={page}
      onNavigate={navigate}
      paneHeader={buildPaneHeader({
        page,
        setup: status,
        profile:
          activeProfile === null
            ? null
            : { name: activeProfile.name, revision: activeProfile.revision },
        semanticProfile: semanticProfileSummary,
        observerStatus: null,
        openSummary: null,
        governanceMarkers: governanceMarkersFromState(persisted),
        trackedEditingEnabled: isTrackedEditingEnabled(),
        selectionChars: null,
        consistencyRan: consistencyResult !== null,
        consistencyComplete: consistencyResult?.coverage.complete ?? false,
      })}
    />
  );

  /*
   * Breadcrumbs resolve their destination from the parent map (ADR-0137), so a
   * breadcrumb's label is always the page it lands on. The mapped parent is fixed
   * by `PARENT_ROUTE`; the two settings pages return to the page the user was on
   * when they opened them, which is what `resolveParentDestination` resolves.
   */

  /**
   * Leaving the profile editor with no profile returns to the checklist.
   *
   * Navigating here is what makes "Back" mean back: it restores this
   * component's own `page` state, which would otherwise leave the user on the
   * editor with the header as the only way out.
   */
  function leaveProfileEditor(): void {
    navigate("landing");
  }

  if (page === "llm-settings") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <LlmSettings onBack={goToParent} parent={parent} />
        </Suspense>
      </AppShell>
    );
  }

  if (page === "general-settings") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <GeneralSettings onBack={goToParent} parent={parent} />
        </Suspense>
      </AppShell>
    );
  }

  if (page === "troubleshooting") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <DebuggingPanel
            onBack={goToParent}
            coverage={null}
            consistency={consistencyPanelSummary(consistencyResult)}
          />
        </Suspense>
      </AppShell>
    );
  }

  if (page === "profile") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading profile editor…" />}>
          <DeterministicStyle onBack={leaveProfileEditor} />
        </Suspense>
      </AppShell>
    );
  }

  /*
   * Semantic Style, reached with no deterministic profile.
   *
   * The two semantic pages are routable with no active style profile at all —
   * that is precisely when a user needs to learn one — so this branch is here
   * as well as in the profiled shell below. It used to live only in the
   * profiled branch, which made the one page that can create a profile the one
   * page you could not reach without already having one.
   */
  if (page === "semantic-style") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <SemanticStyle
            onBack={() => navigate("semantic-review")}
            onOpenSettings={() => navigate("llm-settings")}
          />
        </Suspense>
      </AppShell>
    );
  }

  if (page === "semantic-review") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading" />}>
          <SemanticReview
            onBack={goToParent}
            onOpenSettings={() => navigate("llm-settings")}
            onOpenSemanticStyle={() => navigate("semantic-style")}
            session={null}
            onSession={() => undefined}
            navigation={arrival}
          />
        </Suspense>
      </AppShell>
    );
  }

  /*
   * Review document, Style and Substance share the one route shell.
   *
   * The document-only page runs the verified profile-free checks so a first
   * Style result needs no setup; the workspace route hosts both lenses, so the
   * drawer entries open the same workspace and store on their own lens.
   */
  if (page === "workspace" || page === "review" || page === "consistency" || page === "tone") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading" />}>
          <WorkspaceRoute
            page={page}
            hasProfile={false}
            onBack={goToParent}
            onOpenProfile={() => navigate("profile")}
            onOpenSettings={() => navigate("llm-settings")}
          />
        </Suspense>
      </AppShell>
    );
  }

  if (page === "governance-policy") {
    return (
      <AppShell header={header}>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <GovernancePolicy onBack={goToParent} onOpenProfile={() => navigate("profile")} />
        </Suspense>
      </AppShell>
    );
  }

  return (
    <AppShell header={header}>
      <Suspense fallback={<LoadingState label="Loading…" />}>
        <Home
          state={{
            setup: status,
            deterministic: null,
            semantic: null,
            consistency: consistencyResult,
            activeDeterministicProfile: null,
            activeSemanticProfile: selectActiveProfile(persisted, "semantic")
              ? {
                  name: selectActiveProfile(persisted, "semantic")!.name,
                  revision: selectActiveProfile(persisted, "semantic")!.revision,
                }
              : null,
          }}
          onNavigate={navigate}
        />
      </Suspense>
    </AppShell>
  );
}

function PaneShellWithProfile({
  activeProfile,
  initialPage,
}: {
  activeProfile: StyleProfile;
  initialPage: PaneInitialPage;
}): React.ReactNode {
  const [caps, setCaps] = useState<WordCapabilities | null>(null);
  // Persisted state is read through the store, not `loadState()`, so a consent
  // toggle or provider connection saved in Settings is visible here in the same
  // render pass rather than after the user navigates away and back.
  const persisted = usePersistedState();
  const {
    consistencyResult,
    semanticReviewStatus,
    setSemanticReviewStatus,
    semanticSession,
    setSemanticSession,
  } = useWorkspaceContext();
  /**
   * Whether the pane watches the document on its own.
   *
   * Persisted and defaulted on, but previously never read anywhere — the
   * observer started unconditionally, so the setting was a stored intention
   * with no effect. Turning it off now actually stops the automatic scans while
   * keeping the observer constructible for an on-demand scan.
   */
  const autoScan = persisted.settings.autoScan;
  const activeGovernanceProfile = resolveGovernanceProfile(persisted, activeProfile);
  const activeSemanticProfileRecord = selectActiveProfile(persisted, "semantic");
  const semanticProfileSummary =
    activeSemanticProfileRecord === null
      ? null
      : { name: activeSemanticProfileRecord.name, revision: activeSemanticProfileRecord.revision };
  const { page, navigate, parent, goToParent } = usePageNavigation(initialPage);
  useRouteStatusAnnouncement(routeLabel(page));
  useEffect(() => () => resetFindingNavigation(), [page]);
  const [status, setStatus] = useState<DocumentObserverStatus | null>(null);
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
   * Derived from the current coverage report rather than stored. It used to be
   * written only by `onRescan`, so a scope the new scan had resolved, or that the
   * policy no longer required, stayed on screen for the rest of the session: the
   * note named blockers the run no longer had.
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
  /*
   * Back to "not established" when the tab is left — but not for Troubleshooting.
   *
   * The flag describes what the Semantic page is holding right now, and it is
   * unmounted the moment the user navigates away. Leaving the last answer in
   * place on an unrelated page would be meaningless, but Troubleshooting is the
   * page whose entire purpose is to report this flag: clearing it on arrival
   * meant the panel the user opened to find out why Apply was greyed out always
   * answered "not established", and the state had to survive being observed.
   */
  useEffect(() => {
    if (
      page === "semantic-review" ||
      page === "semantic-style" ||
      page === "troubleshooting" ||
      page === "landing"
    ) {
      return;
    }
    setSemanticReviewStatus(null);
  }, [page]);
  /**
   * One live region for the whole pane.
   *
   * The observer, the apply path, and the consistency review each have their own
   * message, and each of them used to render its own `role="status"` element, so
   * two of them could speak in the same tick. The visible messages stay visible;
   * only the announcement is consolidated here, and the priority order that
   * decides which sentence wins lives in `deriveAnnouncement` where it is
   * testable on its own.
   */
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
    /*
     * `startObserver` is gated on the preference rather than the observer being
     * created: the observer object itself is what an on-demand scan drives, so
     * with auto-scan off the pane keeps a handle it can still scan with on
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

  /*
   * The instruction that arrived with the pane, held so the page that owns the
   * action can read it. Consuming it once here and passing it down keeps the
   * single-consumption guarantee in one place: an effect inside the Semantic
   * page that re-read storage would fire again every time the user navigated
   * back to it.
   */
  const arrival = useTaskpaneArrival(navigate, {
    onScan: () => observerRef.current?.onDocumentChanged(),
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
    lastAnnounced.current = sentence;
    if (sentence === null) announcement.clear();
    else announceOwned(sentence);
  }, [status, hostBlocker, announcement, announceOwned]);

  if (
    page === "llm-settings" ||
    page === "general-settings" ||
    page === "profile" ||
    page === "governance-policy" ||
    page === "workspace" ||
    page === "review" ||
    page === "consistency" ||
    page === "tone" ||
    page === "semantic-review" ||
    page === "semantic-style" ||
    page === "troubleshooting"
  ) {
    /*
     * Breadcrumbs resolve their destination from the parent map (ADR-0137), so a
     * breadcrumb's label is always the page it lands on. The mapped parent is fixed
     * by `PARENT_ROUTE`; the two settings pages return to the page the user was on
     * when they opened them, which is what `resolveParentDestination` resolves.
     * `profile` and `semantic-style` sit under the review they serve.
     */
    return (
      <AppShell
        header={
          <AppHeader
            activePage={page}
            onNavigate={navigate}
            paneHeader={buildPaneHeader({
              page,
              setup: setupStatusFromState(persisted),
              profile: { name: activeProfile.name, revision: activeProfile.revision },
              semanticProfile: semanticProfileSummary,
              observerStatus: status,
              openSummary: null,
              governanceMarkers: governanceMarkersFromState(persisted),
              trackedEditingEnabled: isTrackedEditingEnabled(),
              selectionChars: semanticReviewStatus?.heldChars ?? null,
              consistencyRan: consistencyResult !== null,
              consistencyComplete: consistencyResult?.coverage.complete ?? false,
            })}
          />
        }
      >
        <Suspense fallback={<LoadingState label="Loading…" />}>
          {page === "llm-settings" ? (
            <LlmSettings onBack={goToParent} parent={parent} />
          ) : page === "general-settings" ? (
            <GeneralSettings onBack={goToParent} parent={parent} />
          ) : page === "profile" ? (
            <DeterministicStyle onBack={goToParent} capabilities={caps} />
          ) : page === "governance-policy" ? (
            <GovernancePolicy onBack={goToParent} onOpenProfile={() => navigate("profile")} />
          ) : page === "workspace" ||
            page === "review" ||
            page === "consistency" ||
            page === "tone" ? (
            <WorkspaceRoute
              page={page}
              hasProfile
              onBack={goToParent}
              onOpenProfile={() => navigate("profile")}
              onOpenSettings={() => navigate("llm-settings")}
              onUpdateProfile={(patch) => {
                applyProfileAdoptionPatch(patch, new Date().toISOString());
              }}
            />
          ) : page === "semantic-style" ? (
            <SemanticStyle onBack={goToParent} onOpenSettings={() => navigate("llm-settings")} />
          ) : page === "semantic-review" ? (
            <SemanticReview
              onBack={goToParent}
              onOpenSettings={() => navigate("llm-settings")}
              onOpenSemanticStyle={() => navigate("semantic-style")}
              onReviewStatus={setSemanticReviewStatus}
              /*
               * The session is owned here, above the page, so navigating away and
               * back does not discard a review the user has paid for. The page
               * owns the actions; this owns what survives a navigation — the same
               * split `consistencyResult` already uses.
               */
              session={semanticSession}
              onSession={setSemanticSession}
              navigation={arrival}
            />
          ) : (
            /*
             * The current Accept blocker is passed through so Troubleshooting
             * reports the same refusal the review page shows, rather than a
             * second, stale account of it.
             */
            <DebuggingPanel
              onBack={goToParent}
              coverage={status?.coverage ?? null}
              acceptBlocker={acceptBlocker}
              // The report's own account of what it compared, passed through
              // rather than recomputed. The engine distinguishes "no model was
              // consulted" from "some pairs were skipped" and the remedy
              // differs between them, so collapsing both to "did not run" would
              // send the user to the wrong setting half the time.
              consistency={consistencyPanelSummary(consistencyResult)}
              // `null` for "not established" and `false` for "read and found
              // nothing" are the same answer here only because both mean no
              // selection is held. The panel's third state is the page having
              // never reported at all, which this cannot be: the effect above
              // clears the state on the way out, so a null here always means the
              // pages are not open. `null` survives as `null`: `undefined !== null`
              // is true, which would report a page that was never opened as a
              // selection that was captured.
              semanticSelectionCaptured={
                semanticReviewStatus === null ? null : semanticReviewStatus.heldChars !== null
              }
              semanticSelectionChars={semanticReviewStatus?.heldChars ?? null}
              semanticPreservationRefused={semanticReviewStatus?.preservationRefused ?? false}
              semanticFailureCode={semanticReviewStatus?.failureCode ?? null}
            />
          )}
        </Suspense>
      </AppShell>
    );
  }

  const homeState: HomeState = {
    setup: setupStatusFromState(persisted),
    deterministic: status,
    semantic: semanticReviewStatus,
    consistency: consistencyResult,
    activeDeterministicProfile: {
      name: activeProfile.name,
      revision: activeProfile.revision,
    },
    activeSemanticProfile: semanticProfileSummary,
  };
  return (
    <AppShell
      header={
        <AppHeader
          activePage="landing"
          onNavigate={navigate}
          paneHeader={buildPaneHeader({
            page: "landing",
            setup: homeState.setup,
            profile: { name: activeProfile.name, revision: activeProfile.revision },
            semanticProfile: semanticProfileSummary,
            observerStatus: status,
            openSummary: null,
            governanceMarkers: governanceMarkersFromState(persisted),
            trackedEditingEnabled: isTrackedEditingEnabled(),
            selectionChars: semanticReviewStatus?.heldChars ?? null,
            consistencyRan: consistencyResult !== null,
            consistencyComplete: consistencyResult?.coverage.complete ?? false,
          })}
        />
      }
    >
      <Suspense fallback={<LoadingState label="Loading…" />}>
        <Home state={homeState} onNavigate={navigate} />
      </Suspense>
    </AppShell>
  );
}
