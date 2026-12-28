/** The two AI controllers behind one run bar, and what each last reported. */
import { useRef } from "react";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../analysis/structure";
import { aiFeatureDescriptor } from "../settings/aiFeatureDisclosure";
import type { RunBarProps, RunFailure, RunLine } from "./components/RunBar";
import type { EngineRow } from "./components/StartPanel";
import { AI_ENGINES, useCombinedRun, type RunEntry } from "./useCombinedRun";
import type { AiRunRecord, ToneResult } from "./useWorkspaceShellState";
import type { DocumentOnlyReviewController } from "./useDocumentOnlyReview";
import { useWorkspaceSubstanceRun } from "./useWorkspaceSubstanceRun";
import { TONE_EMPTY_NOTICE, useWorkspaceToneRun } from "./useWorkspaceToneRun";

const FEATURES = {
  tone: { feature: "toneReview", label: "Tone", about: "how it sounds" },
  substance: { feature: "consistencyReview", label: "Substance", about: "what it says" },
} as const;

const TONE_STAGES = {
  structure: "Reading the document",
  profile: "Reading each passage",
  compare: "Comparing passages",
  adjudicate: "Checking the differences",
} as const;

export interface RunAreaOptions {
  lens: RunEntry;
  report: ConsistencyReport | null;
  onReport: (report: ConsistencyReport | null) => void;
  toneResult: ToneResult | null;
  onToneResult: (result: ToneResult | null) => void;
  aiRun: AiRunRecord | null;
  onRun: (record: AiRunRecord) => void;
  onOpenSettings: () => void;
  style?: Pick<DocumentOnlyReviewController, "report" | "governance"> | undefined;
  /** The document as last read. */
  live?: DocumentStructure | null | undefined;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;

function reviewedLine(record: AiRunRecord): string {
  const time = new Date(record.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return record.words === null
    ? `Reviewed · ${time}`
    : `Reviewed ${record.words.toLocaleString("en-US")} words · ${time}`;
}

export function useRunArea(options: RunAreaOptions) {
  const { lens, report, toneResult, style } = options;
  /* The switch is read again at Send, so notes are never sent after it is turned off. */
  const explanatory = () =>
    style?.governance()?.scope.checkNotesAgainstText === true
      ? (style.report?.notes?.explanations ?? [])
      : [];
  const substance = useWorkspaceSubstanceRun({
    onResult: options.onReport,
    notes: explanatory,
    live: options.live,
  });
  const tone = useWorkspaceToneRun(
    options.onToneResult,
    toneResult?.report.revision ?? null,
    options.live,
  );
  const controllers = { tone, substance };
  /* What Send said it would send: a finished run forgets its size and measures again. */
  const sent = useRef<number | null>(null);
  const combined = useCombinedRun(controllers, lens, () => {
    options.onRun({ words: sent.current, at: new Date().toISOString() });
  });
  const send = (only?: "tone" | "substance"): void => {
    const sizes = AI_ENGINES.flatMap((id) =>
      (only === undefined ? combined.selected[id] : id === only)
        ? (controllers[id].words ?? [])
        : [],
    );
    sent.current = sizes.length === 0 ? null : Math.max(...sizes);
    combined.send(only);
  };

  /* One line covers the whole Send, so it must name the notes whichever engine shows it. */
  const sendsNotes = combined.selected.substance && substance.runPanel.phase === "ready";
  const { exclusions } = substance.runPanel;
  const rows: EngineRow[] = AI_ENGINES.map((id) => ({
    id,
    label: FEATURES[id].label,
    about: FEATURES[id].about,
    disclosure: aiFeatureDescriptor(FEATURES[id].feature).disclosure,
    model: { ...controllers[id].runPanel, ...(sendsNotes ? { exclusions } : {}) },
    words: controllers[id].words,
    included: combined.selected[id],
    onInclude: (on) => combined.select(id, on),
    onAllow: controllers[id].allow,
  }));

  const running: RunLine[] = [
    ...(tone.progress === null
      ? []
      : [
          {
            label: "Tone",
            stage: `${TONE_STAGES[tone.progress.stage]}, ${tone.progress.done} of ${tone.progress.total}`,
          },
        ]),
    ...(substance.progress === null
      ? []
      : [
          {
            label: "Substance",
            stage: `${substance.progress.message}, ${Math.round(substance.progress.fraction * 100)}%`,
          },
        ]),
  ];

  const failures: RunFailure[] = AI_ENGINES.flatMap((id) => {
    const outcome = combined.outcomes[id];
    return outcome?.status === "failed"
      ? [{ id, label: FEATURES[id].label, reason: outcome.reason ?? "The run failed." }]
      : [];
  });
  const failed = new Set(failures.map((failure) => failure.reason));

  const notes = [
    ...AI_ENGINES.flatMap((id) =>
      combined.outcomes[id]?.status === "stale"
        ? [
            `The document or profile changed while ${FEATURES[id].label} was running. Send again for current results.`,
          ]
        : [],
    ),
    ...(substance.cancelled || tone.notice !== null || substance.notice !== null
      ? [tone.notice, substance.notice, substance.cancelled ? "Stopped" : null]
      : []),
    ...(tone.preflight?.eligibleSegments === 0 ? [TONE_EMPTY_NOTICE] : []),
  ].flatMap((note) => (note === null || note === undefined ? [] : [note]));
  const errors = [tone.message, substance.message, combined.message].flatMap((message) =>
    message === null || failed.has(message) ? [] : [message],
  );

  const estimate = tone.preflight?.[tone.scope];
  const bar: RunBarProps = {
    panel: {
      rows,
      ...(estimate === undefined
        ? {}
        : {
            sampling: {
              scope: tone.scope,
              onScope: tone.setScope,
              estimate: `${counted(estimate.sections, "section")} · ${counted(estimate.segments, "passage")} · ${counted(estimate.batches, "request")}${
                estimate.sampled ? " · a sample of the document" : ""
              }`,
            },
          }),
      onSend: () => send(),
      onConnect: options.onOpenSettings,
      onManage: options.onOpenSettings,
      ...(combined.granted ? { onStopRechecks: combined.stopRechecks } : {}),
    },
    panelOpen:
      (lens === "tone" && toneResult === null) || (lens === "substance" && report === null),
    running,
    onCancel: combined.cancel,
    ...(options.aiRun === null || (report === null && toneResult === null)
      ? {}
      : { reviewed: reviewedLine(options.aiRun) }),
    failures,
    onRetry: (id) => send(id),
    notes,
    errors,
  };

  const stale = tone.stale || substance.stale;
  return { tone, substance, bar, stale, running: running.length > 0 };
}
