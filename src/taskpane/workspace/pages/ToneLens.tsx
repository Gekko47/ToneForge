/** The Tone lens (Batch 42 / W4.10): run, overview, then one card per difference. */
import React, { useState, useSyncExternalStore } from "react";
import { Button, Radio, RadioGroup, makeStyles, tokens } from "@fluentui/react-components";
import { Breadcrumb } from "../../shell";
import { parentRoute } from "../../routes";
import { useShellAnnouncementOnChange } from "../../shell/announcementContext";
import CoverageNotice from "../components/CoverageNotice";
import RunPanel from "../components/RunPanel";
import ToFixTray from "../components/ToFixTray";
import ToneOverview from "../components/ToneOverview";
import { copyText } from "../copyText";
import type { WorkspaceStore } from "../queueStore";
import { useToneItems } from "../useToneItems";
import { useToneReplacement } from "../useToneReplacement";
import type { ToneResult } from "../useWorkspaceShellState";
import { TONE_EMPTY_NOTICE, useWorkspaceToneRun } from "../useWorkspaceToneRun";

export interface ToneLensProps {
  store: WorkspaceStore;
  result: ToneResult | null;
  onResult: (result: ToneResult | null) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalM },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

const STAGES = {
  structure: "Reading the document",
  profile: "Reading each passage",
  compare: "Comparing passages",
  adjudicate: "Checking the differences",
} as const;

export default function ToneLens({
  store,
  result,
  onResult,
  onBack,
  onOpenSettings,
}: ToneLensProps): React.ReactNode {
  const styles = useStyles();
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const run = useWorkspaceToneRun(onResult, result?.report.revision ?? null);
  const replacement = useToneReplacement(store);
  const { view, onResolution } = useToneItems(result, store, replacement.open);
  const progressLine =
    run.progress === null
      ? null
      : `${STAGES[run.progress.stage]} (${run.progress.done} of ${run.progress.total})…`;
  useShellAnnouncementOnChange(progressLine);

  const minorKeys = new Set(view?.minor.map((entry) => entry.issue.id) ?? []);
  const items = snapshot.items.filter((item) => item.engine === "tone");
  const tray = (title: string, list: typeof items): React.ReactNode =>
    list.length === 0 ? null : (
      <ToFixTray
        title={title}
        items={list}
        statuses={snapshot.statuses}
        notes={snapshot.notes}
        onResolution={onResolution}
        renderPanel={(item) => replacement.panelFor(item.key)}
        onRestore={(key) => store.setStatus(key, "open")}
        onCopyLog={(text) => {
          void copyText(text);
        }}
        expandedKey={expandedKey}
        onExpandedKeyChange={setExpandedKey}
      />
    );
  const estimate = run.preflight?.[run.scope];
  const coverage = result?.report.coverage;

  return (
    <div data-page="tone" className={styles.root}>
      <Breadcrumb parent={parentRoute("tone")} onBack={onBack} />

      {run.preflight !== null && run.progress === null ? (
        <RadioGroup
          aria-label="How much to review"
          layout="horizontal"
          value={run.scope}
          onChange={(_event, data) => run.setScope(data.value === "quick" ? "quick" : "full")}
        >
          <Radio value="quick" label="Quick" />
          <Radio value="full" label="Full" />
        </RadioGroup>
      ) : null}
      {estimate !== undefined ? (
        <p className={styles.note}>
          {`${estimate.sections} sections · ${estimate.segments} passages · ${estimate.batches} requests${
            estimate.sampled ? " · a sample of the document" : ""
          }`}
        </p>
      ) : null}
      <RunPanel
        feature="toneReview"
        model={run.runPanel}
        onAllow={run.allow}
        onSend={run.send}
        onConnect={onOpenSettings}
        onManage={onOpenSettings}
        onCancel={run.cancel}
        progress={
          progressLine === null ? undefined : (
            <div>
              <p className={styles.note}>{progressLine}</p>
              <Button onClick={run.cancel}>Cancel review</Button>
            </div>
          )
        }
      />

      {run.message !== null ? (
        <p role="alert" className={styles.note}>
          {run.message}
        </p>
      ) : null}
      {run.notice !== null ? <p className={styles.note}>{run.notice}</p> : null}
      {run.preflight?.eligibleSegments === 0 ? (
        <p className={styles.note}>{TONE_EMPTY_NOTICE}</p>
      ) : null}
      {run.stale ? (
        <p role="status" className={styles.note}>
          The document has changed since this review. Re-check sends only the passages that changed.
        </p>
      ) : null}
      {result !== null && run.progress === null ? (
        <Button onClick={() => run.recheck(result)}>Re-check</Button>
      ) : null}

      {coverage !== undefined && !coverage.complete ? (
        <>
          <CoverageNotice
            ariaLabel="Tone coverage"
            examined={coverage.segmentsProfiled + coverage.segmentsCached}
            total={coverage.eligibleSegments}
            counts={{
              failed: coverage.segmentsFailed + coverage.segmentsUnparseable,
              skipped: coverage.adjudicationsSkipped + coverage.adjudicationsCapped,
            }}
          />
          {coverage.limitations.map((limitation) => (
            <p key={limitation} className={styles.note}>
              {limitation}
            </p>
          ))}
        </>
      ) : null}

      {view !== null ? (
        <>
          <ToneOverview view={view} />
          {items.length === 0 ? (
            <p className={styles.note}>
              {coverage?.complete === true
                ? "No unexplained differences in tone were found."
                : "No differences were found in the parts that were reviewed."}
            </p>
          ) : null}
          {tray(
            "To look at",
            items.filter((item) => !minorKeys.has(item.key)),
          )}
          {tray(
            "Minor differences",
            items.filter((item) => minorKeys.has(item.key)),
          )}
        </>
      ) : null}
    </div>
  );
}
