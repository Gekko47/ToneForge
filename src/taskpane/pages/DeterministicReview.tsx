import React from "react";
import { Button } from "@fluentui/react-components";
import { Breadcrumb } from "../shell";
import { parentRoute } from "../routes";
import { DisclosurePanel } from "../components/common";
import CoverageBanner from "../components/CoverageBanner";
import StaleBanner from "../components/StaleBanner";
import IgnoredFindings from "../components/IgnoredFindings";
import FindingTypeList from "../components/FindingTypeList";
import FindingDetailOverlay from "../components/FindingDetailOverlay";
import { projectFindingsByType, type FindingTypeGroup } from "../findingsByType";
import {
  describeCategoryGroups,
  describeOpenFindings,
  type OpenFindingsSummary,
} from "../findingsSummary";

/*
 * The prop types are derived from the components that consume them rather than
 * re-declared. A second declaration of "what a coverage report is" is a second
 * thing that can drift, and this page exists because the router was carrying a
 * page — it should not also carry a private copy of every child's contract.
 */
type OverlayProps = React.ComponentProps<typeof FindingDetailOverlay>;
type Finding = NonNullable<OverlayProps["finding"]>;
type OverlayAccept = NonNullable<OverlayProps["onAccept"]>;
type OverlayAcceptAll = NonNullable<OverlayProps["onAcceptAll"]>;
type OverlayFindingHandler = NonNullable<OverlayProps["onSkip"]>;
type DisclosureToggle = NonNullable<React.ComponentProps<typeof DisclosurePanel>["onToggle"]>;
type CoverageProps = React.ComponentProps<typeof CoverageBanner>;
type IgnoredProps = React.ComponentProps<typeof IgnoredFindings>;
type GroupSelect = NonNullable<React.ComponentProps<typeof FindingTypeList>["onSelect"]>;
/**
 * `CoverageBanner`'s props are optional, so their types include `undefined`.
 * The page always passes an answer — a report or an explicit `null` — so the
 * optional `undefined` is removed and the `null` is kept: "not read" is a real
 * answer this page forwards, not an absent prop.
 */
type Coverage = Exclude<CoverageProps["coverage"], undefined>;
type DeterministicCoverage = Exclude<CoverageProps["deterministicCoverage"], undefined>;

/** One blocking reason the host or the review leaves on the page, or none. */
export interface HostReadiness {
  verdict: "ready" | "blocked" | "pending";
  message: string;
}

export interface DeterministicReviewProps {
  onBack: () => void;

  /** The findings the user can see, already filtered against the ignore list. */
  findings: readonly Finding[];
  findingsOpen: boolean;
  onToggleFindings: DisclosureToggle;
  /** Opens the one-finding overlay for a type group. */
  onOpenGroup: GroupSelect;
  /** The counts the toolbar and the findings header both read. */
  summary: OpenFindingsSummary;
  /** Review decisions that no longer describe anything in the document. */
  expiredDecisions: number;

  /** The type group being reviewed one finding at a time, if any. */
  overlayGroup: FindingTypeGroup | null;
  overlayPosition: number;
  /** Why Accept is unavailable, in one sentence, or null when it is available. */
  acceptBlocker: string | null;
  /** What happened to the previous Accept, shown beside the overlay's actions. */
  reviewNote: string | null;
  onCloseOverlay: () => void;
  onPreviousFinding: () => void;
  onNextFinding: () => void;
  onAcceptFinding: OverlayAccept;
  onAcceptAllOfType: OverlayAcceptAll;
  onSkipFinding: OverlayFindingHandler;
  onIgnoreFinding: OverlayFindingHandler;

  /** The scan's account of the document, or null before the first scan. */
  status: ReviewScanStatus | null;
  hostReadiness: HostReadiness;
  /** Why auto-preview declined, when it did. */
  previewNote: string | null;
  /**
   * Re-reads the document because it changed under the last scan.
   *
   * Kept separate from the two rescan actions below rather than merged into one:
   * this one is owed to a *changed document*, the coverage one also opens the
   * banner it was refused in, and the toolbar one clears the preview first. One
   * prop for all three would have to pick one of those behaviours and silently
   * change the other two.
   */
  onRescanStale: () => void;
  onOpenGeneralSettings: () => void;

  ignoredEntries: IgnoredProps["entries"];
  onRestoreIgnored: IgnoredProps["onRestore"];

  coverage: Coverage;
  deterministicCoverage: DeterministicCoverage;
  openFindings: number;
  coverageIncomplete: boolean;
  coverageOpen: boolean;
  onToggleCoverage: () => void;
  onRescanCoverage: () => void;
  /** The scopes a blocker named, repeated outside the collapsible banner. */
  uncheckedScopes: readonly string[];
  onRescanNow: () => void;
  scanning: boolean;
}

/** The two fields this page reads from the observer's status. */
export interface ReviewScanStatus {
  phase: string;
  stale: boolean;
  hostUnavailable: boolean;
}

/**
 * Deterministic Review.
 *
 * It was six separate `page === "review"` blocks inside `PaneShellWithProfile`,
 * which meant the router contained a page: the review's own ordering, its own
 * copy, and its own six conditionals lived beside the routing that chose it. The
 * split is named in ADR-0157 and changes no behaviour — the blocks keep their DOM
 * order, and the page keeps the comment explaining that order, because the order
 * *is* the design: findings, then their qualification, then the set-aside list,
 * then coverage, then the whole-document actions.
 *
 * The page owns no state and starts no work. It is a function of the props the
 * shell already held, which is what makes it testable without a host: the six
 * conditional blocks could only be reached by mounting the whole pane.
 */
export default function DeterministicReview({
  onBack,
  findings,
  findingsOpen,
  onToggleFindings,
  onOpenGroup,
  summary,
  expiredDecisions,
  overlayGroup,
  overlayPosition,
  acceptBlocker,
  reviewNote,
  onCloseOverlay,
  onPreviousFinding,
  onNextFinding,
  onAcceptFinding,
  onAcceptAllOfType,
  onSkipFinding,
  onIgnoreFinding,
  status,
  hostReadiness,
  previewNote,
  onRescanStale,
  onOpenGeneralSettings,
  ignoredEntries,
  onRestoreIgnored,
  coverage,
  deterministicCoverage,
  openFindings,
  coverageIncomplete,
  coverageOpen,
  onToggleCoverage,
  onRescanCoverage,
  uncheckedScopes,
  onRescanNow,
  scanning,
}: DeterministicReviewProps): React.ReactNode {
  return (
    <>
      {/*
        The parent comes from the same map every other page uses (ADR-0137), so
        the breadcrumb's label is the page the press lands on. It was given
        explicitly here because this was the one destination rendered inline
        rather than through a page component; that reason is gone, the
        breadcrumb is not.
      */}
      <Breadcrumb parent={parentRoute("review")} onBack={onBack} />

      <div className="tf-section">
        <DisclosurePanel
          title={
            <>
              Findings <span>{findings.length}</span>
            </>
          }
          ariaLabel="Findings section"
          open={findingsOpen}
          onToggle={onToggleFindings}
        >
          <>
            <p className="tf-sub">
              {describeOpenFindings(summary)}
              {describeCategoryGroups(summary.byGroup) !== "" &&
                ` / ${describeCategoryGroups(summary.byGroup)}`}
            </p>
            <FindingTypeList groups={projectFindingsByType(findings)} onSelect={onOpenGroup} />
            {expiredDecisions > 0 && (
              <p className="tf-sub">
                {expiredDecisions} review decision{expiredDecisions === 1 ? "" : "s"} expired
                because the document or review policy changed. Review the findings again.
              </p>
            )}
          </>
        </DisclosurePanel>
      </div>

      <FindingDetailOverlay
        group={overlayGroup}
        finding={overlayGroup?.findings[overlayPosition] ?? null}
        remaining={overlayGroup ? overlayGroup.findings.length - overlayPosition - 1 : 0}
        total={overlayGroup?.findings.length ?? 0}
        position={overlayPosition + 1}
        acceptDisabled={acceptBlocker !== null}
        acceptDisabledReason={acceptBlocker}
        applyNote={reviewNote}
        onClose={onCloseOverlay}
        onPrevious={onPreviousFinding}
        onNext={onNextFinding}
        onAccept={onAcceptFinding}
        onAcceptAll={onAcceptAllOfType}
        onSkip={onSkipFinding}
        onIgnore={onIgnoreFinding}
      />

      <StaleBanner
        stale={status?.stale ?? false}
        hostUnavailable={status?.hostUnavailable ?? false}
        onRescan={onRescanStale}
      />

      {/*
        The host verdict, stated before any preview exists. It used to be a
        footnote saying readiness would be checked later, which told the user
        nothing until after they had clicked Apply.
      */}
      {hostReadiness.verdict !== "ready" && (
        <p
          className={
            hostReadiness.verdict === "blocked"
              ? "tf-readiness tf-readiness-blocked"
              : "tf-readiness"
          }
        >
          {hostReadiness.message}{" "}
          {hostReadiness.verdict === "blocked" && (
            <Button onClick={onOpenGeneralSettings}>Open General Settings</Button>
          )}
        </p>
      )}

      {/*
        The one thing auto-preview owes the user when it declines: the reason, and
        what would produce a preview instead. Silence here would read as "the pane
        is working" while nothing was planned.
      */}
      {previewNote !== null && <p className="tf-sub">{previewNote}</p>}

      <IgnoredFindings entries={ignoredEntries} onRestore={onRestoreIgnored} />

      <div className="tf-section tf-section-divider">
        {/*
          Coverage sits under Ignored findings, qualifying the list above without
          being a warning the user must clear before reviewing: it is a statement
          about the analysis that produced the list.
        */}
        <CoverageBanner
          coverage={coverage}
          deterministicCoverage={deterministicCoverage}
          openFindings={openFindings}
          open={coverageIncomplete || coverageOpen}
          onToggle={onToggleCoverage}
          onRescan={onRescanCoverage}
        />
        {uncheckedScopes.length > 0 && (
          <p className="tf-coverage-blocked" role="status">
            Not checked: {uncheckedScopes.join(", ")}. Apply stays unavailable until the scope is
            read, or until you stop requiring it in the governance policy.
          </p>
        )}
      </div>

      {/*
        One whole-document action, below the findings navigation.
        Re-scan Now is always available — it is the only way back to a fresh
        list when auto-scan is off. The "Apply all changes" button that used to
        sit here is gone: Apply lives in the section that lists what it will do.
      */}
      <div className="tf-actions">
        <Button onClick={onRescanNow} disabled={scanning}>
          {scanning ? "Re-scanning…" : "Re-scan now"}
        </Button>
      </div>
    </>
  );
}
