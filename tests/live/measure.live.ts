/**
 * The two halves of a measuring run, started only by `scripts/measure-live.mjs`.
 *
 * The name does not end in `.test.ts`, so `npm test` and `npm run verify` never
 * collect it. `plan` reads the documents and sends nothing.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { LIVE_PROVIDER, openLiveGateway } from "./liveProvider";
import { loadSet } from "./markedDocument";
import { planSet, PROMPT_VERSIONS, runSet, type MeasuredEngine, type RunSettings } from "./runSet";
import { renderScores, scoreRuns } from "./score";

interface Job {
  readonly step: "plan" | "run";
  readonly set: string;
  readonly model: string;
  readonly secondModel?: string;
  readonly engines: readonly MeasuredEngine[];
  readonly runs: number;
  readonly maxRequests: number;
  readonly out: string;
  readonly commit: string;
}

const job = JSON.parse(process.env["TF_MEASURE_JOB"] ?? "{}") as Job;
const settings: RunSettings = job;

it.runIf(job.step === "plan")("plans the run", () => {
  const { documents, refused } = loadSet(job.set, LIVE_PROVIDER);
  const plan = { ...planSet(documents, settings), provider: LIVE_PROVIDER, refused };
  writeFileSync(job.out, JSON.stringify(plan));
});

it.runIf(job.step === "run")("measures the chosen model", { timeout: 0 }, async () => {
  const { documents } = loadSet(job.set, LIVE_PROVIDER);
  expect(documents.length).toBeGreaterThan(0);
  const gateway = await openLiveGateway({
    apiKey: process.env["OPENROUTER_API_KEY"] ?? "",
    maxRequests: job.maxRequests,
  });
  try {
    const runs = await runSet(
      documents,
      settings,
      {
        general: gateway.provider(job.model),
        second:
          job.secondModel === undefined ? undefined : await gateway.secondModel(job.secondModel),
      },
      (done, total) => process.stdout.write(`${done} of ${total} reviews done\n`),
    );
    const results = scoreRuns(runs, settings);
    const date = new Date().toISOString().slice(0, 10);
    const facts = {
      provider: LIVE_PROVIDER,
      date,
      commit: job.commit,
      requests: gateway.sent(),
      stoppedAtLimit: gateway.atLimit(),
    };
    const report = renderScores(results, runs, settings, facts);
    mkdirSync(job.out, { recursive: true });
    const name = join(job.out, `${date}-${job.model.replace(/[^a-z0-9.-]+/gi, "-")}`);
    writeFileSync(`${name}.md`, report);
    writeFileSync(
      `${name}.json`,
      JSON.stringify({ facts, model: job.model, prompts: PROMPT_VERSIONS, results }, null, 2),
    );
    process.stdout.write(`\n${report}\nSaved: ${name}.md\n`);
  } finally {
    await gateway.close();
  }
});
