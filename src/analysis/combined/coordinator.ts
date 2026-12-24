/**
 * Run the selected engines over one captured document (Batch 55). A pure
 * coordinator: the engines arrive as runners, and one engine's failure never
 * discards another's report.
 */
import {
  createProviderCallScheduler,
  withScheduledProvider,
  type ProviderCallScheduler,
  type SchedulableProvider,
} from "../../shared/utils/providerCallScheduler";
import {
  COMBINED_PROVIDER_MAX_CONCURRENCY,
  type AnyEngineRunner,
  type CombinedContext,
  type CombinedResult,
  type EngineId,
  type EngineOutcome,
  type EngineReports,
  type ProviderRoles,
  type RunProvenance,
} from "./types";

export interface CombinedRunInput {
  readonly context: CombinedContext;
  readonly runners: readonly AnyEngineRunner[];
  readonly currentRevision: () => Promise<string>;
  /** The policy now; an edited profile or governance also makes reports stale. */
  readonly currentPolicy?: () => CombinedContext["policy"];
  readonly signal?: AbortSignal;
  readonly onUpdate?: (outcome: EngineOutcome) => void;
}

function provenanceOf({ revision, policy }: CombinedContext): RunProvenance {
  const { profileId, profileRevision, governanceId, governanceVersion } = policy.provenance;
  return {
    documentRevision: revision,
    profileId,
    profileRevision,
    governanceId,
    governanceVersion,
    profileFree: policy.profileFree === true,
  };
}

/** The governance id is left out: an unsaved default envelope gets a new one. */
function samePolicy(captured: RunProvenance, now: RunProvenance): boolean {
  return (
    captured.profileId === now.profileId &&
    captured.profileRevision === now.profileRevision &&
    captured.governanceVersion === now.governanceVersion
  );
}

/** One wrapper per raw provider, shared by every role and engine that uses it. */
function scheduledRoles(
  scheduler: ProviderCallScheduler,
): (roles: ProviderRoles | undefined) => ProviderRoles {
  const wrapped = new Map<SchedulableProvider, SchedulableProvider>();
  const wrap = (raw: SchedulableProvider): SchedulableProvider => {
    const existing = wrapped.get(raw) ?? withScheduledProvider(raw, scheduler);
    wrapped.set(raw, existing);
    return existing;
  };
  return (roles) => ({
    ...(roles?.general === undefined ? {} : { general: wrap(roles.general) }),
    ...(roles?.decision === undefined ? {} : { decision: wrap(roles.decision) }),
  });
}

export async function runCombined(input: CombinedRunInput): Promise<CombinedResult> {
  const { context, currentRevision, onUpdate } = input;
  const signal = input.signal ?? new AbortController().signal;
  const scheduler = createProviderCallScheduler(COMBINED_PROVIDER_MAX_CONCURRENCY);
  const rolesFor = scheduledRoles(scheduler);

  const runOne = async <Id extends EngineId>(runner: {
    id: Id;
    unavailable?: string | undefined;
    providers?: ProviderRoles | undefined;
    run: (...args: Parameters<AnyEngineRunner["run"]>) => Promise<EngineReports[Id]>;
  }): Promise<EngineOutcome> => {
    const done = (outcome: object): EngineOutcome => {
      const complete = { id: runner.id, ...outcome } as EngineOutcome;
      onUpdate?.(complete);
      return complete;
    };
    if (runner.unavailable !== undefined) {
      return done({ status: "unavailable", reason: runner.unavailable });
    }
    if (signal.aborted) return done({ status: "cancelled" });
    done({ status: "running" });
    try {
      const report = await runner.run(context, {
        signal,
        scheduler,
        providers: rolesFor(runner.providers),
      });
      if (signal.aborted) return done({ status: "cancelled", report });
      const policy = input.currentPolicy?.() ?? context.policy;
      const moved =
        (await currentRevision()) !== context.revision ||
        !samePolicy(provenanceOf(context), provenanceOf({ ...context, policy }));
      return done({ status: moved ? "stale" : "complete", report });
    } catch (error: unknown) {
      if (signal.aborted) return done({ status: "cancelled" });
      return done({
        status: "failed",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const outcomes = await Promise.all(input.runners.map((runner) => runOne(runner)));
  return { provenance: provenanceOf(context), outcomes };
}
