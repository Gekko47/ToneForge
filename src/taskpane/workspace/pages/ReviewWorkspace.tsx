/**
 * The Review workspace: Style, Tone and Substance in one queue (Batch 57).
 * Style runs locally; Substance joins the same queue without removing Style
 * items, and the store and lifted report live above the page.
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
import type { ConsistencyReport } from "../../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../../analysis/structure";
import { isTrackedEditingEnabled } from "../../../reformat";
import { useToaster } from "../../components/common/useToast";
import CoverageNotice from "../components/CoverageNotice";
import ExplainedDifferences from "../components/ExplainedDifferences";
import { copyText } from "../copyText";
import StyleDocumentSummary from "../components/StyleDocumentSummary";
import ToFixTray from "../components/ToFixTray";
import { useWorkspaceStyleReview } from "../useDocumentOnlyReview";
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
import { useProfileAdoption } from "../useProfileAdoption";
import { useStyleGroupApply } from "../useStyleGroupApply";
import { useRelatedItems } from "../useRelatedItems";
import { useSubstanceItems } from "../useSubstanceItems";
import { useCombinedRun } from "../useCombinedRun";
import { useStyleQueue } from "../useStyleQueue";
import { useToneItems } from "../useToneItems";
import { useToneReplacement } from "../useToneReplacement";
import type { ToneResult } from "../useWorkspaceShellState";
import { useWorkspaceToneRun } from "../useWorkspaceToneRun";
import AiRunArea from "./AiRunArea";
import { useWorkspaceStale } from "../useWorkspaceStale";
import { useWorkspaceSubstanceRun } from "../useWorkspaceSubstanceRun";
import type { WorkspaceStore } from "../queueStore";
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";

export type WorkspaceLens = "all" | "style" | "substance";

const ignoreToneResult = (): void => undefined;

export interface ReviewWorkspaceProps {
  store: WorkspaceStore;
  consistencyResult: ConsistencyReport | null;
  onConsistencyResult: (report: ConsistencyReport | null) => void;
  lens?: WorkspaceLens | undefined;
  /** The shared Tone result; omitted where this page does not host Tone. */
  toneResult?: ToneResult | null | undefined;
  onToneResult?: ((result: ToneResult | null) => void) | undefined;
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

const MINOR_TONE = { title: "Minor differences", collapsed: true };

export default function ReviewWorkspace({
  store,
  consistencyResult,
  onConsistencyResult,
  toneResult,
  onToneResult = ignoreToneResult,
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
  const substanceItems = useSubstanceItems(consistencyResult, store, substance.recheck);
  const tone = useWorkspaceToneRun(onToneResult, toneResult?.report.revision ?? null);
  const replacement = useToneReplacement(store);
  const toneItems = useToneItems(toneResult, store, replacement.open);
  const combined = useCombinedRun({ tone, substance });

  const dispatchStyle = useStyleQueue({
    report: style.report,
    store,
    apply: styleGroupApply.apply,
    adoptProfile,
    canUpdateProfile: onUpdateProfile !== undefined,
    onNext: setExpandedKey,
  });

  function handleResolution(item: ReviewItem, resolution: ResolutionOption): void {
    if (item.engine === "style") dispatchStyle(item, resolution);
    else if (item.engine === "substance") substanceItems.dispatch(item, resolution);
    else toneItems.onResolution(item, resolution);
  }

  const linked = useRelatedItems(snapshot.items, consistencyResult);
  const minor = new Set(toneItems.view?.minor.map((entry) => entry.issue.id) ?? []);
  const items = linked
    .filter((item) => lens === "all" || item.engine === lens)
    .map((item) => (minor.has(item.key) ? { ...item, section: MINOR_TONE } : item));
  const styleRows = style.report === null ? [] : buildStyleSummaryRows(style.report);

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

      <AiRunArea
        combinedView={lens === "all"}
        substance={substance}
        tone={tone}
        combined={combined}
        toneResult={toneResult}
        toneView={toneItems.view}
        report={consistencyResult}
        onOpenSettings={onOpenSettings}
      />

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
        renderPanel={(item) => {
          if (item.engine === "substance") return substanceItems.panelFor(item.key);
          return item.engine === "tone" ? replacement.panelFor(item.key) : null;
        }}
      />
      {lens !== "style" ? (
        <ExplainedDifferences entries={consistencyResult?.explained ?? []} />
      ) : null}
      {toaster}
      {profileDialog}
    </div>
  );
}
