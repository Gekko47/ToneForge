/**
 * The Review workspace v1 (Batch 17 / W2.7b): Style and Substance lenses.
 *
 * Style runs on this computer and its results appear immediately. Substance is
 * optional and joins the same one-card queue when its run finishes; cancelling
 * it never removes Style items. One store and the lifted report live above the
 * page, so lens, route and shell switches keep them.
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import { Breadcrumb } from "../../shell";
import { parentRoute } from "../../routes";
import { LoadingState } from "../../components/common/LoadingState";
import ConsistencyReviewProgress from "../../components/ConsistencyReviewProgress";
import { groupConsistencyIssues, toFinding } from "../../../analysis/consistency";
import type { ConsistencyReport } from "../../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../../analysis/structure";
import { goToFinding } from "../../findingNavigation";
import { occurrenceKey } from "../../occurrenceIdentity";
import { isTrackedEditingEnabled } from "../../../reformat";
import { useToaster } from "../../components/common/useToast";
import CoverageNotice from "../components/CoverageNotice";
import RunPanel from "../components/RunPanel";
import StyleDocumentSummary from "../components/StyleDocumentSummary";
import ToFixTray from "../components/ToFixTray";
import { useWorkspaceStyleReview } from "../useDocumentOnlyReview";
import { buildStyleItems } from "../presenters/styleItems";
import {
  groupRecheckStatus,
  preselectedOptionId,
  profilePatchForGroup,
} from "../presenters/styleGroupItems";
import type { ProfileAdoptionPatch } from "../presenters/styleGroupOptions";
import {
  buildStyleSummaryRows,
  styleGroupToast,
  trackedOffConfirmation,
} from "../presenters/styleGroupSummary";
import { buildSubstanceItems } from "../presenters/substanceItems";
import { occurrenceTargetFinding } from "../styleGroupTargets";
import { useProfileAdoption } from "../useProfileAdoption";
import { useStyleGroupApply } from "../useStyleGroupApply";
import { useWorkspaceStale } from "../useWorkspaceStale";
import { useWorkspaceSubstanceRun } from "../useWorkspaceSubstanceRun";
import type { WorkspaceStore } from "../queueStore";
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";

export type WorkspaceLens = "all" | "style" | "substance";

export interface ReviewWorkspaceProps {
  store: WorkspaceStore;
  consistencyResult: ConsistencyReport | null;
  onConsistencyResult: (report: ConsistencyReport | null) => void;
  lens?: WorkspaceLens | undefined;
  hasProfile: boolean;
  onBack: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  /** Test seam: the stale check reads the document structure through this. */
  readStructure?: (() => Promise<DocumentStructure>) | undefined;
  /** Adopts a style-group profile patch through the active profile record. */
  onUpdateProfile?: (patch: ProfileAdoptionPatch) => void | Promise<void>;
}

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  section: {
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
  },
});

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard !== undefined) await navigator.clipboard.writeText(text);
  } catch {
    // A host without clipboard access still keeps the visible summary.
  }
}

export default function ReviewWorkspace({
  store,
  consistencyResult,
  onConsistencyResult,
  lens = "all",
  hasProfile,
  onBack,
  onOpenProfile,
  onOpenSettings,
  readStructure,
  onUpdateProfile,
}: ReviewWorkspaceProps): React.ReactNode {
  const styles = useStyles();
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const { toaster, notify } = useToaster();
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const style = useWorkspaceStyleReview(hasProfile);
  const autoExpandedReport = useRef<object | null>(null);
  useEffect(() => {
    const report = style.report;
    if (report === null || autoExpandedReport.current === report) return;
    autoExpandedReport.current = report;
    const safeGroup = report.variantGroups.find(
      (group) => group.safeOneClick && preselectedOptionId(group) !== null,
    );
    if (safeGroup !== undefined) setExpandedKey(safeGroup.groupKey);
  }, [style.report]);
  const substance = useWorkspaceSubstanceRun({ onResult: onConsistencyResult });
  const { staleCount, recheck } = useWorkspaceStale({
    store,
    styleReport: style.report,
    retryStyle: style.retry,
    ...(readStructure === undefined ? {} : { readStructure }),
  });
  const oneClickConfirmation = trackedOffConfirmation(isTrackedEditingEnabled());
  const styleGroupApply = useStyleGroupApply({
    report: style.report,
    onApplied: async (outcome, groupKey) => {
      if (!outcome.verified) {
        notify(outcome.refusal ?? "Apply failed. Try again or skip this group.", "error");
        return;
      }
      notify(styleGroupToast(outcome.changedCount), "success");
      const next = await style.rescan();
      if (next === null) return;
      const checked = groupRecheckStatus(next, groupKey);
      if (checked.status === "fixed") {
        store.setStatus(groupKey, "fixed", `Changed ${outcome.changedCount} occurrences.`);
      } else {
        store.setStatus(groupKey, "open", "Changes were applied; the group is still mixed.");
      }
    },
  });
  const styleDispatchRef = useRef<(item: ReviewItem, resolution: ResolutionOption) => void>(
    () => undefined,
  );
  const { adopt: adoptProfile, dialog: profileDialog } = useProfileAdoption({
    onUpdateProfile,
    rescan: style.rescan,
    store,
    notify,
  });

  function updateProfileFromSummary(groupKey: string): void {
    const report = style.report;
    if (report === null) return;
    const summary = report.variantGroups.find((group) => group.groupKey === groupKey);
    if (summary === undefined) return;
    const patch: ProfileAdoptionPatch | undefined = profilePatchForGroup(
      summary,
      report.variantOccurrences ?? [],
    );
    if (patch !== undefined) adoptProfile(groupKey, patch);
  }
  const substanceDispatchRef = useRef<(item: ReviewItem, resolution: ResolutionOption) => void>(
    () => undefined,
  );

  useEffect(() => {
    if (style.report === null) return;
    const presenter = buildStyleItems(style.report, {
      goTo: (finding) => {
        void goToFinding(finding);
      },
      skip: (finding) => {
        store.setStatus(occurrenceKey(finding), "acknowledged");
      },
      ignore: (finding) => {
        store.setStatus(occurrenceKey(finding), "notAnIssue");
      },
      applyChoice: (group, optionId) => {
        void styleGroupApply.apply(group.groupKey, optionId);
      },
      updateProfile: (group, patch) => {
        adoptProfile(group.groupKey, patch);
      },
      goToOccurrence: (_group, occurrence) => {
        void goToFinding(occurrenceTargetFinding(occurrence));
      },
      skipGroup: (group) => {
        store.setStatus(group.groupKey, "acknowledged");
      },
      ignoreGroup: (group) => {
        store.setStatus(group.groupKey, "notAnIssue");
      },
      nextGroup: (group) => {
        const next = store.nextOpen(group.groupKey);
        if (next !== null) setExpandedKey(next);
      },
    });
    styleDispatchRef.current = presenter.onResolution;
    store.setItems("style", presenter.items);
  }, [style.report, store, styleGroupApply.apply, adoptProfile]);

  useEffect(() => {
    if (consistencyResult === null) {
      store.setItems("substance", []);
      return;
    }
    const groups = groupConsistencyIssues(consistencyResult.issues);
    const presenter = buildSubstanceItems(groups, {
      chooseStatement: (group, side) => {
        const correct = side === "left" ? "A" : "B";
        const toFix = side === "left" ? "B" : "A";
        store.setStatus(
          group.key,
          "open",
          `Statement ${correct} is correct; fix Statement ${toFix}.`,
        );
      },
      investigate: (group) => {
        store.setStatus(group.key, "open", "Investigate the source before deciding.");
      },
      notConflict: (group) => {
        store.setStatus(group.key, "notAnIssue", "Not a conflict.");
      },
      goTo: (group) => {
        const lead = group.issues[0];
        if (lead !== undefined) {
          void goToFinding(toFinding(lead, () => crypto.randomUUID()));
        }
      },
      skip: (group) => {
        store.setStatus(group.key, "acknowledged");
      },
      copySummary: (_group, summary) => {
        void copyText(summary);
      },
    });
    substanceDispatchRef.current = presenter.onResolution;
    store.setItems("substance", presenter.items);
  }, [consistencyResult, store]);

  function handleResolution(item: ReviewItem, resolution: ResolutionOption): void {
    if (item.engine === "style") styleDispatchRef.current(item, resolution);
    else if (item.engine === "substance") substanceDispatchRef.current(item, resolution);
  }

  const items =
    lens === "all" ? snapshot.items : snapshot.items.filter((item) => item.engine === lens);
  const styleRows = style.report === null ? [] : buildStyleSummaryRows(style.report);
  const coverage = consistencyResult?.coverage;
  const substanceSkipped =
    coverage === undefined
      ? 0
      : coverage.blockOverflowSkipped + coverage.unresolved + coverage.budgetExceeded;

  return (
    <div data-page="workspace" className={styles.root}>
      <Breadcrumb parent={parentRoute("workspace")} onBack={onBack} />

      {!hasProfile ? (
        <section className={styles.section} aria-label="Style profile reminder">
          <p className={styles.note}>
            Showing consistency checks only. Create a style profile to also check against your house
            style.
          </p>
          <Button appearance="primary" onClick={onOpenProfile}>
            Style profile
          </Button>
        </section>
      ) : null}

      <section className={styles.section} aria-label="Run panel">
        <p className={styles.note}>
          <strong>Style</strong> — how it is written · Stays on this computer.
        </p>
        <RunPanel
          feature="consistencyReview"
          model={substance.runPanel}
          onAllow={substance.allow}
          onSend={substance.send}
          onConnect={onOpenSettings}
          onManage={onOpenSettings}
          onCancel={substance.cancel}
          progress={
            substance.progress === null ? undefined : (
              <ConsistencyReviewProgress
                progress={substance.progress}
                cancelled={substance.cancelled}
                onCancel={substance.cancel}
              />
            )
          }
        />
      </section>

      {substance.message !== null ? (
        <p role="alert" className={styles.note}>
          {substance.message}
        </p>
      ) : null}
      {substance.notice !== null ? <p className={styles.note}>{substance.notice}</p> : null}

      {staleCount > 0 ? (
        <MessageBar intent="warning">
          <MessageBarBody>
            <MessageBarTitle>
              {`${staleCount} item${staleCount === 1 ? "" : "s"} may have changed`}
            </MessageBarTitle>
          </MessageBarBody>
          <MessageBarActions>
            <Button onClick={recheck}>Re-check</Button>
          </MessageBarActions>
        </MessageBar>
      ) : null}

      {style.status === "idle" || style.status === "scanning" ? (
        <LoadingState label="Checking the document…" />
      ) : null}
      {style.status === "error" ? (
        <div className={styles.error}>
          <p className={styles.note}>{style.error ?? "The document could not be read."}</p>
          <Button appearance="primary" onClick={style.retry}>
            Try again
          </Button>
        </div>
      ) : null}

      {style.report !== null ? (
        <CoverageNotice
          ariaLabel="Style coverage"
          examined={style.report.coverage.examinedScopes.length}
          total={style.report.coverage.requestedScopes.length}
          counts={{
            failed: style.report.coverage.unsupportedScopes.length,
            excluded: style.report.coverage.excludedScopes.length,
            skipped: style.report.coverage.skippedRuleGroups.length,
          }}
        />
      ) : null}
      {coverage !== undefined ? (
        <CoverageNotice
          ariaLabel="Substance coverage"
          examined={coverage.statementsConsidered}
          total={coverage.statementsTotal}
          counts={{
            skipped: substanceSkipped,
            failed: coverage.decisionParseFailed ? 1 : 0,
          }}
        />
      ) : null}

      {lens !== "substance" && styleRows.length > 0 ? (
        <StyleDocumentSummary
          rows={styleRows}
          selectedKey={expandedKey}
          onSelect={(groupKey) => setExpandedKey(groupKey)}
          {...(onUpdateProfile === undefined ? {} : { onUpdateProfile: updateProfileFromSummary })}
        />
      ) : null}

      <ToFixTray
        items={items}
        statuses={snapshot.statuses}
        notes={snapshot.notes}
        onResolution={handleResolution}
        onCopyLog={(text) => {
          void copyText(text);
        }}
        oneClickConfirmation={oneClickConfirmation}
        expandedKey={expandedKey}
        onExpandedKeyChange={setExpandedKey}
      />
      {toaster}
      {profileDialog}
    </div>
  );
}
