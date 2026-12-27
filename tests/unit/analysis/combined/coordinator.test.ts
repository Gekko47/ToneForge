import { describe, expect, it, vi } from "vitest";
import { runCombined } from "../../../../src/analysis/combined/coordinator";
import {
  COMBINED_PROVIDER_MAX_CONCURRENCY,
  type AnyEngineRunner,
  type CombinedContext,
  type EngineExecution,
  type EngineId,
  type EngineOutcome,
} from "../../../../src/analysis/combined/types";

const context = {
  revision: "r1",
  policy: {
    provenance: {
      profileId: "p",
      profileRevision: 3,
      governanceId: "g",
      governanceVersion: 2,
    },
  },
  structure: {},
} as unknown as CombinedContext;

type Run = (context: CombinedContext, execution: EngineExecution) => Promise<never>;

function runner(id: EngineId, run: Run, extra: object = {}): AnyEngineRunner {
  return { id, run, ...extra } as unknown as AnyEngineRunner;
}
const report = (name: string) => (async () => ({ name })) as unknown as Run;

const unchanged = async (): Promise<string> => "r1";
const statusOf = (outcomes: readonly EngineOutcome[]) =>
  outcomes.map((outcome) => `${outcome.id}:${outcome.status}`);

/** A provider that records how many of its calls are in flight at once. */
function busyProvider(peak: { now: number; max: number }) {
  return {
    name: "busy",
    complete: async (_request: never) => {
      peak.now += 1;
      peak.max = Math.max(peak.max, peak.now);
      await new Promise((resolve) => setTimeout(resolve, 5));
      peak.now -= 1;
      return "ok";
    },
  };
}

describe("runCombined", () => {
  it("keeps each engine's report apart and records what was reviewed", async () => {
    const result = await runCombined({
      context,
      currentRevision: unchanged,
      runners: [runner("style", report("s")), runner("tone", report("t"))],
    });
    expect(statusOf(result.outcomes)).toEqual(["style:complete", "tone:complete"]);
    expect(result.outcomes.map((outcome) => outcome.report)).toEqual([
      { name: "s" },
      { name: "t" },
    ]);
    expect(result.provenance).toMatchObject({ documentRevision: "r1", profileRevision: 3 });
    expect(result).not.toHaveProperty("findings");
  });

  it("isolates a failing engine and never calls an unavailable one", async () => {
    const skipped = vi.fn();
    const result = await runCombined({
      context,
      currentRevision: unchanged,
      runners: [
        runner("style", report("s")),
        runner("tone", skipped, { unavailable: "Tone consent is off." }),
        runner("substance", () => Promise.reject(new Error("provider down"))),
      ],
    });
    expect(statusOf(result.outcomes)).toEqual([
      "style:complete",
      "tone:unavailable",
      "substance:failed",
    ]);
    expect(result.outcomes[2]).toMatchObject({ reason: "provider down" });
    expect(skipped).not.toHaveBeenCalled();
  });

  it("marks a report stale when the document moved, and keeps it", async () => {
    const updates: string[] = [];
    const result = await runCombined({
      context,
      currentRevision: async () => "r2",
      runners: [runner("style", report("s"))],
      onUpdate: (outcome) => updates.push(outcome.status),
    });
    expect(result.outcomes[0]).toMatchObject({ status: "stale", report: { name: "s" } });
    expect(updates).toEqual(["running", "stale"]);
  });

  it("cancels every engine on one signal", async () => {
    const controller = new AbortController();
    const waits: Run = (_context, execution) =>
      new Promise((_resolve, reject) => {
        execution.signal.addEventListener("abort", () => reject(new Error("aborted")));
      });
    const running = runCombined({
      context,
      currentRevision: unchanged,
      signal: controller.signal,
      runners: [runner("tone", waits), runner("substance", waits)],
    });
    controller.abort();
    expect(statusOf((await running).outcomes)).toEqual(["tone:cancelled", "substance:cancelled"]);
  });

  it("never has more provider calls than its limit in flight across engines and roles", async () => {
    const peak = { now: 0, max: 0 };
    const general = busyProvider(peak);
    const decision = busyProvider(peak);
    const calls: Run = async (_context, { providers }) => {
      await Promise.all(
        [providers.general, providers.decision].flatMap((provider) =>
          Array.from({ length: 4 }, () => provider?.complete({} as never)),
        ),
      );
      return {} as never;
    };
    const result = await runCombined({
      context,
      currentRevision: unchanged,
      runners: [
        runner("tone", calls, { providers: { general } }),
        runner("substance", calls, { providers: { general, decision } }),
      ],
    });
    expect(statusOf(result.outcomes)).toEqual(["tone:complete", "substance:complete"]);
    expect(peak.max).toBe(COMBINED_PROVIDER_MAX_CONCURRENCY);
  });

  it("marks a report stale when the profile or governance changed", async () => {
    const edited = {
      provenance: { ...context.policy.provenance, profileRevision: 4 },
    } as unknown as CombinedContext["policy"];
    const result = await runCombined({
      context,
      currentRevision: unchanged,
      currentPolicy: () => edited,
      runners: [runner("tone", report("t"))],
    });
    expect(statusOf(result.outcomes)).toEqual(["tone:stale"]);
  });
});
