#!/usr/bin/env node
/**
 * Measure Tone and Substance on marked-up documents with a real model.
 *
 *   node --env-file=.env scripts/measure-live.mjs --set <folder> --model <id>
 *        [--second-model <id>] [--engine substance|tone] [--runs 3]
 *        [--max-requests <n>] [--out <folder>]
 *
 * It sends document text to OpenRouter and costs money, so it shows what it will
 * send first and goes on only when a person types "send". It cannot be piped.
 * The key is read from OPENROUTER_API_KEY. See docs/calibration-protocol.md.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OPTIONS = ["set", "model", "second-model", "engine", "runs", "max-requests", "out"];

/** Read the command line. Throws a sentence the user can act on. */
export function parseArguments(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index]?.replace(/^--/, "") ?? "";
    const value = argv[index + 1];
    if (!argv[index]?.startsWith("--") || !OPTIONS.includes(name)) {
      throw new Error(`Unknown option: ${argv[index]}`);
    }
    if (value === undefined || value.startsWith("--")) throw new Error(`--${name} needs a value`);
    values[name] = value;
  }
  if (!values.set || !values.model) throw new Error("Give --set <folder> and --model <id>");
  if (values["second-model"] === values.model) {
    throw new Error("--second-model must be a different model");
  }
  if (values.engine !== undefined && !["substance", "tone"].includes(values.engine)) {
    throw new Error("--engine must be substance or tone");
  }
  const whole = (name, fallback) => {
    if (values[name] === undefined) return fallback;
    const number = Number(values[name]);
    if (!Number.isInteger(number) || number < 1) throw new Error(`--${name} must be 1 or more`);
    return number;
  };
  const set = path.resolve(values.set);
  return {
    set,
    model: values.model,
    ...(values["second-model"] === undefined ? {} : { secondModel: values["second-model"] }),
    engines: values.engine === undefined ? ["substance", "tone"] : [values.engine],
    runs: whole("runs", 3),
    maxRequests: whole("max-requests", undefined),
    out: path.resolve(values.out ?? path.join(set, "results")),
  };
}

/** What the person is asked to agree to. */
export function describePlan(plan, options, maxRequests) {
  const models = [options.model, options.secondModel].filter(Boolean).join(" and ");
  return [
    "",
    `This sends the full text of ${plan.documents} document(s) to ${plan.provider}, for ${models}.`,
    `Engines: ${options.engines.join(", ")}. Each document is reviewed ${options.runs} time(s).`,
    `Text sent: at least ${plan.characters.toLocaleString("en-GB")} characters in all.`,
    `Requests: about ${plan.calls}, and never more than ${maxRequests}.`,
    ...(plan.refused.length === 0
      ? []
      : [`Left out, because ${plan.provider} is not approved: ${plan.refused.join(", ")}.`]),
    `Scores are saved in ${options.out}. They hold no document text.`,
    "",
  ].join("\n");
}

function step(job, env) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(ROOT, "node_modules", "vitest", "vitest.mjs"),
      "run",
      "--config",
      path.join(ROOT, "tests", "live", "vitest.config.ts"),
    ],
    {
      cwd: ROOT,
      env: { ...env, TF_MEASURE_JOB: JSON.stringify(job) },
      stdio:
        job.step === "plan" ? ["ignore", "ignore", "inherit"] : ["ignore", "inherit", "inherit"],
    },
  );
  if (result.status !== 0) throw new Error(`The ${job.step} step failed`);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT })
    .toString()
    .trim();
  const scratch = mkdtempSync(path.join(tmpdir(), "toneforge-measure-"));
  const { OPENROUTER_API_KEY: key, ...withoutKey } = process.env;
  try {
    const planFile = path.join(scratch, "plan.json");
    step({ ...options, commit, step: "plan", out: planFile }, withoutKey);
    const plan = JSON.parse(readFileSync(planFile, "utf8"));
    if (plan.documents === 0) {
      throw new Error(`No document in ${options.set} is approved for ${plan.provider}`);
    }
    const maxRequests = options.maxRequests ?? plan.calls * 2;
    console.log(describePlan(plan, options, maxRequests));
    if (!key) throw new Error("OPENROUTER_API_KEY is not set, so nothing was sent");
    if (!process.stdin.isTTY) throw new Error("A person must confirm this, so nothing was sent");
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question('Type "send" to go on: ');
    prompt.close();
    if (answer.trim() !== "send") {
      console.log("Nothing was sent.");
      return;
    }
    step({ ...options, commit, maxRequests, step: "run" }, process.env);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
