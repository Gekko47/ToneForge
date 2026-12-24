/** The AI half of the workspace: the run panel, its messages and AI coverage. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { ConsistencyReport } from "../../../analysis/consistency/contracts/report";
import ConsistencyReviewProgress from "../../components/ConsistencyReviewProgress";
import CoverageNotice from "../components/CoverageNotice";
import EngineRunPanel, { type EngineRow } from "../components/EngineRunPanel";
import RunPanel from "../components/RunPanel";
import ToneOverview from "../components/ToneOverview";
import type { ToneView } from "../../../analysis/tone/presentation/viewModel";
import { AI_ENGINES, type CombinedRun } from "../useCombinedRun";
import type { ToneResult } from "../useWorkspaceShellState";
import type { WorkspaceSubstanceRun } from "../useWorkspaceSubstanceRun";
import type { WorkspaceToneRun } from "../useWorkspaceToneRun";

export interface AiRunAreaProps {
  /** All three engines together; otherwise the Substance panel alone. */
  combinedView: boolean;
  substance: WorkspaceSubstanceRun;
  tone: WorkspaceToneRun;
  combined: CombinedRun;
  toneResult: ToneResult | null | undefined;
  toneView: ToneView | null;
  report: ConsistencyReport | null;
  onOpenSettings: () => void;
}

const useStyles = makeStyles({
  section: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalS },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

const LABELS = { tone: "Tone", substance: "Substance" } as const;

function rowsFor(props: AiRunAreaProps): EngineRow[] {
  const { combined } = props;
  return AI_ENGINES.map((id) => {
    const controller = id === "tone" ? props.tone : props.substance;
    const outcome = combined.outcomes[id];
    return {
      id,
      label: LABELS[id],
      model: controller.runPanel,
      words: controller.words,
      included: combined.selected[id],
      problem: outcome?.status === "failed" ? outcome.reason : undefined,
      stale: outcome?.status === "stale",
      onInclude: (on) => combined.select(id, on),
      onAllow: controller.allow,
      onRetry: () => combined.send(id),
    };
  });
}

function SubstanceCoverage({ report }: { report: ConsistencyReport }): React.ReactNode {
  const styles = useStyles();
  const { coverage } = report;
  const withheld = coverage.unverifiedEvidence ?? 0;
  return (
    <>
      <CoverageNotice
        ariaLabel="Substance coverage"
        examined={coverage.statementsConsidered}
        total={coverage.statementsTotal}
        counts={{
          skipped: coverage.blockOverflowSkipped + coverage.unresolved + coverage.budgetExceeded,
          failed: coverage.decisionParseFailed ? 1 : 0,
        }}
      />
      {withheld > 0 ? (
        <p className={styles.note}>
          {`${withheld} possible conflict${withheld === 1 ? "" : "s"} could not be verified and ${withheld === 1 ? "is" : "are"} not shown.`}
        </p>
      ) : null}
    </>
  );
}

function ToneStatus({
  tone,
  result,
  view,
}: {
  tone: WorkspaceToneRun;
  result: ToneResult | null | undefined;
  view: ToneView | null;
}): React.ReactNode {
  const styles = useStyles();
  const coverage = result?.report.coverage;
  return (
    <>
      {tone.message !== null ? (
        <p role="alert" className={styles.note}>
          {tone.message}
        </p>
      ) : null}
      {tone.notice !== null ? <p className={styles.note}>{tone.notice}</p> : null}
      {tone.stale && result ? (
        <Button onClick={() => tone.recheck(result)}>Re-check tone</Button>
      ) : null}
      {coverage !== undefined ? (
        <CoverageNotice
          ariaLabel="Tone coverage"
          examined={coverage.segmentsProfiled + coverage.segmentsCached}
          total={coverage.eligibleSegments}
          counts={{
            failed: coverage.segmentsFailed + coverage.segmentsUnparseable,
            skipped: coverage.adjudicationsSkipped + coverage.adjudicationsCapped,
          }}
        />
      ) : null}
      {view !== null ? <ToneOverview view={view} /> : null}
    </>
  );
}

export default function AiRunArea(props: AiRunAreaProps): React.ReactNode {
  const styles = useStyles();
  const { combinedView, substance, tone, combined, report, onOpenSettings } = props;
  const toneProgress =
    !combinedView || tone.progress === null ? undefined : (
      <div>
        <p className={styles.note}>
          {`Reviewing tone (${tone.progress.done} of ${tone.progress.total})…`}
        </p>
        <Button onClick={combined.cancel}>Cancel review</Button>
      </div>
    );
  const progress =
    substance.progress === null ? (
      toneProgress
    ) : (
      <ConsistencyReviewProgress
        progress={substance.progress}
        cancelled={substance.cancelled}
        onCancel={combinedView ? combined.cancel : substance.cancel}
      />
    );

  return (
    <>
      <section className={styles.section} aria-label="Run panel">
        <p className={styles.note}>
          <strong>Style</strong> — how it is written · Stays on this computer.
        </p>
        {combinedView ? (
          <EngineRunPanel
            rows={rowsFor(props)}
            running={combined.running}
            onSend={() => combined.send()}
            onCancel={combined.cancel}
            onConnect={onOpenSettings}
            onManage={onOpenSettings}
            onStopRechecks={combined.granted ? combined.stopRechecks : undefined}
            progress={progress}
          />
        ) : (
          <RunPanel
            feature="consistencyReview"
            model={substance.runPanel}
            onAllow={substance.allow}
            onSend={substance.send}
            onConnect={onOpenSettings}
            onManage={onOpenSettings}
            onCancel={substance.cancel}
            progress={progress}
          />
        )}
      </section>

      {substance.message !== null ? (
        <p role="alert" className={styles.note}>
          {substance.message}
        </p>
      ) : null}
      {substance.notice !== null ? <p className={styles.note}>{substance.notice}</p> : null}
      {combinedView && combined.message !== null ? (
        <p role="alert" className={styles.note}>
          {combined.message}
        </p>
      ) : null}
      {report !== null ? <SubstanceCoverage report={report} /> : null}
      {combinedView ? (
        <ToneStatus tone={tone} result={props.toneResult} view={props.toneView} />
      ) : null}
    </>
  );
}
