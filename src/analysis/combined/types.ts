/** The combined review's run contract. Type-only analysis imports (D17). */
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import type {
  ProviderCallScheduler,
  SchedulableProvider,
} from "../../shared/utils/providerCallScheduler";
import type { ConsistencyReport } from "../consistency/contracts/report";
import type { DeterministicReviewReport } from "../deterministic/contracts";
import type { DocumentStructure } from "../structure/types";
import type { ToneReport } from "../tone/contracts/report";

export const COMBINED_PROVIDER_MAX_CONCURRENCY = 3;

export interface EngineReports {
  style: DeterministicReviewReport;
  tone: ToneReport;
  substance: ConsistencyReport;
}
export type EngineId = keyof EngineReports;

/** Everything captured once, so the engines review the same document. */
export interface CombinedContext {
  readonly revision: string;
  readonly policy: ResolvedPolicy;
  readonly structure: DocumentStructure;
}

export interface RunProvenance {
  readonly documentRevision: string;
  readonly profileId: string;
  readonly profileRevision: number;
  readonly governanceId: string;
  readonly governanceVersion: number;
  readonly profileFree: boolean;
}

export interface ProviderRoles {
  readonly general?: SchedulableProvider | undefined;
  readonly decision?: SchedulableProvider | undefined;
}

export interface EngineExecution {
  readonly signal: AbortSignal;
  readonly scheduler: ProviderCallScheduler;
  /** The runner's providers, each wrapped so every call takes a shared permit. */
  readonly providers: ProviderRoles;
}

export interface EngineRunner<Id extends EngineId = EngineId> {
  readonly id: Id;
  /** Why this engine cannot run (no consent, no provider). It is then not called. */
  readonly unavailable?: string | undefined;
  readonly providers?: ProviderRoles | undefined;
  run(context: CombinedContext, execution: EngineExecution): Promise<EngineReports[Id]>;
}
export type AnyEngineRunner = { [Id in EngineId]: EngineRunner<Id> }[EngineId];

export type EngineStatus =
  "running" | "complete" | "failed" | "cancelled" | "stale" | "unavailable";

export type EngineOutcomeFor<Id extends EngineId> = {
  readonly id: Id;
  readonly status: EngineStatus;
  /** Present when the engine produced one, including a stale report. */
  readonly report?: EngineReports[Id];
  readonly reason?: string;
};
export type EngineOutcome = { [Id in EngineId]: EngineOutcomeFor<Id> }[EngineId];

export interface CombinedResult {
  readonly provenance: RunProvenance;
  /** One outcome per runner, in the order given. Findings are never merged. */
  readonly outcomes: readonly EngineOutcome[];
}
