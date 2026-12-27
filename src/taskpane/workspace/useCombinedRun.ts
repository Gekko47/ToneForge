/**
 * One Send over the selected AI engines (Batch 57). Style needs no Send. Each
 * engine keeps its own consent, cache and grant; the coordinator gives them one
 * document, one call scheduler and isolated failures.
 */
import { useRef, useState } from "react";
import { usePaneVisibility } from "../state/usePaneVisibility";
import { runCombined } from "../../analysis/combined/coordinator";
import type { AnyEngineRunner, EngineOutcome } from "../../analysis/combined/types";
import { documentOnlyPolicy } from "../../analysis/deterministic/documentOnlyPolicy";
import { buildStructure } from "../../analysis/structure";
import { loadState } from "../../core/state/persistence";
import { hashText } from "../../shared/utils/text";
import { getStructuredSnapshot } from "../../word/documentReader";
import {
  decisionProviderFromState,
  generalModelFromState,
  generalProviderFromState,
  generalProviderNameFromState,
} from "../settings/providerComposition";
import { mintRunConfirmation } from "./runConfirmation";
import type { RunExecution, RunOutcome } from "./runExecution";
import { structureInputFrom } from "./useWorkspaceStale";
import { activeTonePolicy, type WorkspaceToneRun } from "./useWorkspaceToneRun";
import type { WorkspaceSubstanceRun } from "./useWorkspaceSubstanceRun";

export type AiEngine = "tone" | "substance";
export const AI_ENGINES: readonly AiEngine[] = ["tone", "substance"];

export interface CombinedRun {
  selected: Readonly<Record<AiEngine, boolean>>;
  select: (engine: AiEngine, on: boolean) => void;
  outcomes: Readonly<Partial<Record<AiEngine, EngineOutcome>>>;
  running: boolean;
  /** A completed run left a session grant that re-checks may use. */
  granted: boolean;
  message: string | null;
  send: (only?: AiEngine) => void;
  cancel: () => void;
  stopRechecks: () => void;
}

interface Controllers {
  tone: WorkspaceToneRun;
  substance: WorkspaceSubstanceRun;
}

function unavailableReason(controller: Controllers[AiEngine]): string | undefined {
  const { phase } = controller.runPanel;
  if (phase === "consent-off") return "Not allowed yet.";
  if (phase === "no-provider") return "No AI provider is connected.";
  return undefined;
}

function reportOf<Report>(outcome: RunOutcome<Report>): Report {
  if (outcome.status === "complete") return outcome.report;
  throw new Error(outcome.status === "failed" ? outcome.reason : "The run was stopped.");
}

async function runEngines(
  engines: readonly AiEngine[],
  controllers: Controllers,
  signal: AbortSignal,
  onUpdate: (outcome: EngineOutcome) => void,
): Promise<void> {
  const snapshot = await getStructuredSnapshot();
  const document = structureInputFrom(snapshot);
  const state = loadState();
  const confirmation = mintRunConfirmation({
    engines: [...engines],
    runId: Date.now(),
    revision: snapshot.contentHash,
    provider: generalProviderNameFromState(state),
    model: generalModelFromState(state) ?? "",
    scopeHash: hashText(document.fullText),
  });
  const general = generalProviderFromState(state);
  const decision = decisionProviderFromState(state);
  const providers = {
    ...(general === undefined ? {} : { general }),
    ...(decision === undefined ? {} : { decision }),
  };
  const runners = engines.map((id): AnyEngineRunner => {
    const shared = { unavailable: unavailableReason(controllers[id]), providers };
    const execution = (abort: AbortSignal, wrapped: object): RunExecution => ({
      signal: abort,
      providers: wrapped as RunExecution["providers"],
      snapshot,
      confirmation,
    });
    return id === "tone"
      ? {
          ...shared,
          id,
          run: async (_context, at) =>
            reportOf(await controllers.tone.run(execution(at.signal, at.providers))),
        }
      : {
          ...shared,
          id,
          run: async (_context, at) =>
            reportOf(await controllers.substance.run(execution(at.signal, at.providers))),
        };
  });
  const currentPolicy = () => activeTonePolicy() ?? documentOnlyPolicy();
  await runCombined({
    context: {
      revision: snapshot.contentHash,
      policy: currentPolicy(),
      structure: buildStructure(document),
    },
    runners,
    signal,
    currentRevision: async () => (await getStructuredSnapshot()).contentHash,
    currentPolicy,
    onUpdate,
  });
}

/** The engines ticked on arrival: all from *Review document*, one from its tab. */
export type RunEntry = "all" | "style" | AiEngine;

export function useCombinedRun(
  controllers: Controllers,
  entry: RunEntry = "all",
  onComplete?: (engine: AiEngine) => void,
): CombinedRun {
  const [ticks, setTicks] = useState<Partial<Record<string, boolean>>>({});
  const tickOf = (engine: AiEngine): boolean =>
    ticks[`${entry}:${engine}`] ?? (entry === "all" || entry === engine);
  const selected = { tone: tickOf("tone"), substance: tickOf("substance") };
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const [outcomes, setOutcomes] = useState<CombinedRun["outcomes"]>({});
  const [running, setRunning] = useState(false);
  const [granted, setGranted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function send(only?: AiEngine): Promise<void> {
    const engines = AI_ENGINES.filter((id) =>
      only === undefined
        ? selected[id] && unavailableReason(controllers[id]) === undefined
        : id === only,
    );
    if (engines.length === 0 || abortRef.current !== null) return;
    const abort = new AbortController();
    abortRef.current = abort;
    setRunning(true);
    setMessage(null);
    try {
      await runEngines(engines, controllers, abort.signal, (outcome) => {
        if (outcome.id === "style") return;
        const id = outcome.id;
        setOutcomes((current) => ({ ...current, [id]: outcome }));
        if (outcome.status === "complete") {
          setGranted(true);
          onCompleteRef.current?.(id);
        }
      });
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  const stopRechecks = (): void => {
    controllers.tone.stopRechecks();
    controllers.substance.stopRechecks();
    setGranted(false);
  };
  // The leave to re-check ends with the pane. A run already confirmed carries on.
  usePaneVisibility({ onHidden: stopRechecks });

  return {
    selected,
    select: (engine, on) => setTicks((current) => ({ ...current, [`${entry}:${engine}`]: on })),
    outcomes,
    running,
    granted,
    message,
    send: (only) => {
      void send(only);
    },
    cancel: () => {
      abortRef.current?.abort();
      controllers.tone.cancel();
      controllers.substance.cancel();
    },
    stopRechecks,
  };
}
