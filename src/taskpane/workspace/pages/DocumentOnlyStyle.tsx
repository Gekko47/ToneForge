/**
 * Style with no profile (Batch 13 / D15).
 *
 * The document-only page owns the one-shot controller and renders the
 * profile-free findings as review cards. It is deliberately small: it does not
 * wire the profiled shell's ~35-prop `DeterministicReview`.
 */
import React, { useMemo, useState } from "react";
import { Button, Card, makeStyles, tokens } from "@fluentui/react-components";
import { Breadcrumb } from "../../shell";
import { parentRoute } from "../../routes";
import { LoadingState } from "../../components/common/LoadingState";
import { occurrenceKey } from "../../occurrenceIdentity";
import { isTrackedEditingEnabled } from "../../../reformat";
import { goToFinding } from "../../findingNavigation";
import { useToaster } from "../../components/common/useToast";
import CoverageNotice from "../components/CoverageNotice";
import ReviewItemCard from "../components/ReviewItemCard";
import StyleDocumentSummary from "../components/StyleDocumentSummary";
import { useDocumentOnlyReview } from "../useDocumentOnlyReview";
import { buildStyleItems } from "../presenters/styleItems";
import { groupRecheckStatus } from "../presenters/styleGroupItems";
import {
  buildStyleSummaryRows,
  styleGroupToast,
  trackedOffConfirmation,
} from "../presenters/styleGroupSummary";
import { occurrenceTargetFinding } from "../styleGroupTargets";
import { useStyleGroupApply } from "../useStyleGroupApply";
import type { ItemStatus } from "../statuses";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  banner: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
  },
  bannerText: {
    margin: 0,
    overflowWrap: "anywhere",
  },
  heading: {
    margin: `${tokens.spacingVerticalS} 0 0`,
    fontSize: tokens.fontSizeBase400,
  },
  results: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
    marginTop: tokens.spacingVerticalS,
  },
  cards: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  error: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalS,
    marginTop: tokens.spacingVerticalS,
  },
  errorText: {
    margin: 0,
    overflowWrap: "anywhere",
  },
});

export interface DocumentOnlyStyleProps {
  onBack: () => void;
  /** Opens the Style profile control that adds house-style checks. */
  onOpenProfile: () => void;
}

export default function DocumentOnlyStyle({
  onBack,
  onOpenProfile,
}: DocumentOnlyStyleProps): React.ReactNode {
  const styles = useStyles();
  const { toaster, notify } = useToaster();
  const { status, report, error, retry, rescan } = useDocumentOnlyReview();
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, ItemStatus>>({});
  const oneClickConfirmation = trackedOffConfirmation(isTrackedEditingEnabled());
  const styleGroupApply = useStyleGroupApply({
    report,
    onApplied: async (outcome, groupKey) => {
      if (!outcome.verified) {
        notify(outcome.refusal ?? "Apply failed. Try again or skip this group.", "error");
        return;
      }
      notify(styleGroupToast(outcome.changedCount), "success");
      const next = await rescan();
      if (next === null) return;
      const checked = groupRecheckStatus(next, groupKey);
      setStatuses((current) => ({
        ...current,
        [groupKey]: checked.status,
      }));
    },
  });

  const presenter = useMemo(() => {
    if (report === null) return null;
    return buildStyleItems(report, {
      skip: (finding) => {
        setStatuses((current) => ({ ...current, [occurrenceKey(finding)]: "acknowledged" }));
      },
      ignore: (finding) => {
        setStatuses((current) => ({ ...current, [occurrenceKey(finding)]: "notAnIssue" }));
      },
      next: (finding) => {
        const index = report.findings.findIndex((candidate) => candidate.id === finding.id);
        const next = report.findings[(index + 1) % report.findings.length];
        if (next !== undefined) setExpandedKey(occurrenceKey(next));
      },
      applyChoice: (group, optionId) => {
        void styleGroupApply.apply(group.groupKey, optionId);
      },
      goToOccurrence: (_group, occurrence) => {
        void goToFinding(occurrenceTargetFinding(occurrence));
      },
      skipGroup: (group) => {
        setStatuses((current) => ({ ...current, [group.groupKey]: "acknowledged" }));
      },
      ignoreGroup: (group) => {
        setStatuses((current) => ({ ...current, [group.groupKey]: "notAnIssue" }));
      },
      nextGroup: (group) => {
        const index = report.variantGroups.findIndex((entry) => entry.groupKey === group.groupKey);
        const next = report.variantGroups[(index + 1) % report.variantGroups.length];
        if (next !== undefined) setExpandedKey(next.groupKey);
      },
    });
  }, [report, styleGroupApply.apply]);

  const items = presenter?.items ?? [];
  const summaryRows = report === null ? [] : buildStyleSummaryRows(report);
  const requestedKey =
    expandedKey === null ? (items[0]?.key ?? null) : expandedKey === "" ? null : expandedKey;
  const activeKey =
    requestedKey !== null && items.some((item) => item.key === requestedKey)
      ? requestedKey
      : (items[0]?.key ?? null);

  return (
    <div data-page="review" className={styles.root}>
      <Breadcrumb parent={parentRoute("review")} onBack={onBack} />

      <Card className={styles.banner} appearance="subtle">
        <p className={styles.bannerText}>
          Showing consistency checks only. Create a style profile to also check against your house
          style.
        </p>
        <Button appearance="primary" onClick={onOpenProfile}>
          Style profile
        </Button>
      </Card>

      <section aria-label="Style checks">
        <h2 className={styles.heading}>Style checks</h2>

        {status === "idle" || status === "scanning" ? (
          <LoadingState label="Checking the document…" />
        ) : null}

        {status === "error" ? (
          <div className={styles.error}>
            <p className={styles.errorText}>{error ?? "The document could not be read."}</p>
            <Button appearance="primary" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : null}

        {status === "ready" && report !== null ? (
          <div className={styles.results}>
            <CoverageNotice
              examined={report.coverage.examinedScopes.length}
              total={report.coverage.requestedScopes.length}
              counts={{
                failed: report.coverage.unsupportedScopes.length,
                excluded: report.coverage.excludedScopes.length,
                skipped: report.coverage.skippedRuleGroups.length,
              }}
            />
            {report.coverage.skippedRuleGroups.length > 0 ? (
              <p className={styles.note}>
                {`Skipped checks (${report.coverage.skippedRuleGroups
                  .map((entry) => entry.group)
                  .join(", ")}): requires a style profile.`}
              </p>
            ) : null}
            {summaryRows.length > 0 ? (
              <StyleDocumentSummary
                rows={summaryRows}
                selectedKey={expandedKey}
                onSelect={(groupKey) => setExpandedKey(groupKey)}
              />
            ) : null}
            {items.length === 0 ? (
              <p className={styles.note}>No consistency issues found.</p>
            ) : (
              <div className={styles.cards}>
                {items.map((item) => (
                  <ReviewItemCard
                    key={item.key}
                    item={item}
                    status={statuses[item.key] ?? "open"}
                    expanded={activeKey === item.key}
                    onToggle={(key) => setExpandedKey(activeKey === key ? "" : key)}
                    onResolution={(reviewItem, resolution) => {
                      presenter?.onResolution(reviewItem, resolution);
                    }}
                    oneClickConfirmation={oneClickConfirmation}
                  />
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>
      {toaster}
    </div>
  );
}
