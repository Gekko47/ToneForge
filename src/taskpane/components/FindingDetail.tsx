/**
 * FindingDetail — the body of a finding card, shared by every surface.
 *
 * This exists because a finding was being presented two ways. Document
 * Governance rendered it as a listbox option with a header, a message, the
 * before/after text, a location, and three actions. The Consistency Review
 * rendered a different set of cards with its own header, its own wording, and no
 * actions at all — so a conflict found by an AI review could not be navigated to,
 * reviewed, or ignored, and the two surfaces could drift apart silently.
 *
 * Extracting the body is what makes "one finding format" true rather than
 * aspirational. Both surfaces render the same landmarks, the same location
 * treatment, and the same action set, so a reviewer learns it once.
 *
 * **One shell, two densities (`variant`).** The owner was right that a single
 * slim card discards information the Consistency Review genuinely needs. Rather
 * than splitting the component — which is how the two formats drifted in the first
 * place — the structure is shared and `variant` selects the density:
 *
 * - `consistency` keeps the full header, because on that surface risk and the
 *   review context are the information.
 * - `deterministic` prints a one-line summary and moves source, risk and the
 *   described location into a collapsed detail region. They are *moved*, not
 *   dropped: a reader who wants them opens one control.
 *
 * The variant is passed by the caller and never inferred from `finding.source`.
 * Inferring it would make the density a function of a data field, which is exactly
 * how a surface that knows its own context ends up rendering the wrong one.
 *
 * `evidence` is the one addition. A deterministic finding is about one span of
 * text before and after; a consistency finding is about the distance between two
 * statements, which is a different shape and gets the comparison panel instead of
 * the Actual/Expected pair. Both are optional, and a finding with neither is
 * still a valid finding.
 */

import React, { useState } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { Finding } from "../../core/domain/Finding";
import { goToFinding } from "../findingNavigation";
import { describeFindingLocation } from "../findingLocation";
import { unapprovableReason } from "../approvalControls";
import { describeCategory } from "../findingsByType";
import EvidenceSplit from "./EvidenceSplit";
import { DisclosurePanel } from "./common";

const useDetailRegionStyles = makeStyles({
  root: {
    margin: `${tokens.spacingVerticalXS} 0`,
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground2,
  },
});

/** The two statements a cross-report finding compared. */
export interface FindingEvidence {
  left: string;
  right: string;
  sectionLeft: string;
  sectionRight: string;
  /** How many engine reports this pair produced; 0 when it was reported once. */
  repeats?: number | undefined;
}

/**
 * Which surface is presenting this finding.
 *
 * `consistency` is the richer header; `deterministic` is the slim one. Required
 * rather than defaulted, so a new caller cannot inherit a density by accident.
 */
export type FindingVariant = "deterministic" | "consistency";

export interface FindingDetailProps {
  finding: Finding;
  /** Which density to render. Passed by the caller; never inferred. */
  variant: FindingVariant;
  evidence?: FindingEvidence | undefined;
  /**
   * Replaces the computed location line.
   *
   * A finding the engine could not place has no range, and printing
   * "0–0" would be a location that is wrong rather than one that is absent. The
   * caller knows this; the finding does not carry it, so it is passed in.
   */
  locationNote?: string | undefined;
  onIgnore?: ((findingId: string) => void) | undefined;
  /** Skip this occurrence for the current review while it stays visible. */
  onSkip?: ((finding: Finding) => void) | undefined;
}

function DetailRegion({ children }: { children: React.ReactNode }): React.ReactNode {
  const styles = useDetailRegionStyles();
  return (
    <DisclosurePanel title="Details" className={styles.root}>
      {children}
    </DisclosurePanel>
  );
}

export default function FindingDetail({
  finding,
  variant,
  evidence,
  locationNote,
  onIgnore,
  onSkip,
}: FindingDetailProps): React.ReactNode {
  const [navigationState, setNavigationState] = useState<
    { status: "idle" } | { status: "working" } | { status: "message"; message: string }
  >({ status: "idle" });
  const navigationStatusId = `finding-navigation-status-${finding.id}`;
  const sourceLabel =
    finding.source === "deterministic"
      ? "Deterministic"
      : finding.source === "ai"
        ? "AI"
        : finding.source;
  const reviewContextLabel = finding.source === "ai" ? "Current AI review" : "Document scan";
  const severityLabel = finding.severity.charAt(0).toUpperCase() + finding.severity.slice(1);
  const riskLabel = finding.risk
    ? finding.risk.charAt(0).toUpperCase() + finding.risk.slice(1)
    : "None";
  const statusLabel = finding.status.charAt(0).toUpperCase() + finding.status.slice(1);
  /*
   * UX-1: this finding is real, and the user has to fix it themselves.
   * `correctionAvailable: false` means the engine found a genuine deviation and
   * declines to write to it, so the reason is stated in words while Go to text
   * stays: navigation is exactly what a manual correction needs.
   */
  const manualReason = unapprovableReason(finding);
  const manualCorrection = manualReason !== null;

  async function handleGoToText(): Promise<void> {
    setNavigationState({ status: "working" });
    try {
      /*
       * Through the shared guard, not the locator.
       *
       * Every card calling `navigateToFinding` itself meant two quick clicks
       * started two host navigations, and whichever finished last won — so the
       * card that said "selected" was the one that happened to resolve last,
       * not the one the user most recently asked for. A host transaction cannot
       * be cancelled, so the guard supersedes rather than interrupts.
       */
      const result = await goToFinding(finding);
      setNavigationState({
        status: "message",
        message: result.superseded
          ? "A newer request replaced this one; the document was not moved here."
          : result.message,
      });
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      setNavigationState({
        status: "message",
        message: `Finding ${finding.id} could not be selected: ${detail}`,
      });
    }
  }

  const location = (
    <>
      {locationNote ?? (
        <>
          Location: {describeFindingLocation(finding)}
          {finding.nodeIds.length > 0 && ` · Node: ${finding.nodeIds[0]}`}
        </>
      )}
    </>
  );

  const { ruleName, parent } = describeCategory(finding.category);

  return (
    <div className="tf-finding-detail">
      <header className="tf-finding-card-header">
        <strong className="tf-finding-category">{`${parent} - ${ruleName}`}</strong>
        <span className="tf-finding-meta">
          {/*
            Slim on the deterministic surface, full on the consistency one.

            UX-3: for a typography substitution, source, "Document scan" and
            risk are constant — `risk` is `none` for essentially every
            deterministic finding — so they are the noise a twenty-row list is
            mostly made of. They are moved into the detail region below, not
            deleted: a reader who wants them opens one control.
          */}
          {variant === "consistency"
            ? `${sourceLabel} · ${reviewContextLabel} · ${severityLabel} · Risk: ${riskLabel} · ${statusLabel}`
            : `${severityLabel} · ${statusLabel}`}
        </span>
      </header>

      <p className="tf-finding-message">{finding.message}</p>

      {finding.explanation && (
        <p className="tf-finding-explanation">Explanation: {finding.explanation}</p>
      )}

      {evidence ? (
        <EvidenceSplit
          left={evidence.left}
          right={evidence.right}
          sectionLeft={evidence.sectionLeft}
          sectionRight={evidence.sectionRight}
          repeats={evidence.repeats ?? 0}
        />
      ) : finding.actual !== undefined && finding.expected !== undefined ? (
        /*
         * Actual and expected as one before→after (UX-3).

         * Two separate labelled paragraphs made the reader hold both halves in
         * their head to see the substitution. Rendered as a pair only when both
         * exist — a finding with an `expected` and no `actual` (a missing thing,
         * say) is not a substitution, and "→ (nothing)" would misdescribe it.
         */
        <p className="tf-finding-detail-line">
          <span className="tf-finding-actual">{finding.actual}</span>
          <span aria-hidden="true"> → </span>
          <span className="sr-only">should be</span>
          <span className="tf-finding-expected">{finding.expected}</span>
        </p>
      ) : (
        <>
          {finding.actual && (
            <p className="tf-finding-detail-line">
              <strong>Actual:</strong> {finding.actual}
            </p>
          )}
          {finding.expected && (
            <p className="tf-finding-detail-line">
              <strong>Expected:</strong> {finding.expected}
            </p>
          )}
        </>
      )}

      {/*
        The location is described, not printed as raw numbers (UX-3). A table
        finding used to read "Location: 2–3 (section)", because three
        structures shared one `sectionRange` helper;
        `describeFindingLocation` prefers the finding's own target and falls
        back to the range only for a text finding, which is the one thing the
        range alone does describe.

        On the deterministic surface it lives here rather than in a footer: a
        footer on every card is a line of near-constant text under each row, and
        the group header already says where the set is.
      */}
      {variant === "consistency" ? (
        <footer className="tf-finding-location">{location}</footer>
      ) : (
        <DetailRegion>
          <p className="tf-finding-detail-line">
            {sourceLabel} · {reviewContextLabel} · Risk: {riskLabel}
          </p>
          <p className="tf-finding-detail-line">{location}</p>
        </DetailRegion>
      )}

      {manualCorrection && (
        <p className="tf-finding-manual">
          <strong>Manual correction required.</strong> {manualReason}
        </p>
      )}

      <nav className="tf-finding-actions" aria-label="Finding actions">
        <Button
          onClick={() => void handleGoToText()}
          disabled={navigationState.status === "working"}
          aria-describedby={navigationStatusId}
        >
          {navigationState.status === "working" ? "Going to text…" : "Go to text"}
        </Button>
        {onSkip && <Button onClick={() => onSkip(finding)}>Skip</Button>}
        {onIgnore && <Button onClick={() => onIgnore(finding.id)}>Ignore</Button>}
      </nav>
      <p id={navigationStatusId} className="tf-sub">
        {navigationState.status === "message" ? navigationState.message : ""}
      </p>
    </div>
  );
}
