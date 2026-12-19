#!/usr/bin/env node
/**
 * File-size guard (Batch 2 / R:B0.2).
 *
 * Caps tracked guarded files (source 400, tests 500, fixtures 600, scripts
 * 400) and ratchets pre-existing oversize files through
 * `scripts/file-size-baseline.json` ({ "<path>": <lines> }). A file above its
 * cap must be baselined; a baselined file may not grow, a shrink prompts a
 * lower baseline, and a stale entry (missing or no longer over cap) must be
 * removed. `--write-baseline` lowers/removes only; a declared wiring exception
 * needs one exact path and a reason:
 * `--write-baseline --allow-growth <path> --reason "<batch and justification>"`.
 * Wildcard/global growth is refused and the override is one-shot.
 *
 * Exit codes: 0 ok; 1 for violations, invalid arguments or baseline failure.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FILE_SIZE_CAPS = Object.freeze({ source: 400, test: 500, fixture: 600, script: 400 });
export const FILE_SIZE_BASELINE_PATH = "scripts/file-size-baseline.json";

const SOURCE_PATTERN = /^src\/.*\.(?:ts|tsx)$/;
const FIXTURE_PATTERN = /^tests\/fixtures\/.*\.(?:ts|tsx)$/;
const TEST_PATTERN = /^tests\/.*\.(?:ts|tsx)$/;
const SCRIPT_PATTERN = /^scripts\/.*\.mjs$/;
const WILDCARD_PATTERN = /[*?[\]{}]/;

/** The line cap for a guarded path, or `null` when the path is not guarded. */
export function fileCap(filePath) {
  if (SOURCE_PATTERN.test(filePath)) return FILE_SIZE_CAPS.source;
  if (FIXTURE_PATTERN.test(filePath)) return FILE_SIZE_CAPS.fixture;
  if (TEST_PATTERN.test(filePath)) return FILE_SIZE_CAPS.test;
  if (SCRIPT_PATTERN.test(filePath)) return FILE_SIZE_CAPS.script;
  return null;
}

/** Count lines in a tracked file's text; a trailing newline is not a line. */
export function countLines(text) {
  if (text.length === 0) return 0;
  return text.replace(/\r?\n$/, "").split(/\r?\n/).length;
}

function parseArguments(argv) {
  const options = { writeBaseline: false, allowGrowth: null, reason: null };
  let index = 0;
  while (index < argv.length) {
    const argument = argv[index];
    if (argument === "--write-baseline") {
      options.writeBaseline = true;
      index += 1;
    } else if (argument === "--allow-growth" || argument === "--reason") {
      const key = argument === "--allow-growth" ? "allowGrowth" : "reason";
      if (options[key] !== null) throw new Error(`${argument} may be supplied only once`);
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`${argument} requires a value`);
      }
      options[key] = value;
      index += 2;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  if (options.allowGrowth !== null) {
    if (!options.writeBaseline) throw new Error("--allow-growth requires --write-baseline");
    if (options.reason === null || options.reason.trim().length === 0) {
      throw new Error("--allow-growth requires --reason with a non-empty justification");
    }
    if (options.allowGrowth.trim().length === 0 || WILDCARD_PATTERN.test(options.allowGrowth)) {
      throw new Error(`--allow-growth refuses wildcard or empty path "${options.allowGrowth}"`);
    }
    if (fileCap(options.allowGrowth) === null) {
      throw new Error(`"${options.allowGrowth}" is not a guarded source, test or script file`);
    }
  } else if (options.reason !== null) {
    throw new Error("--reason requires --allow-growth");
  }
  return options;
}

function readTrackedFiles(root) {
  return execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
    .split(/\r?\n/)
    .filter((file) => file.length > 0);
}

function readLineCounts(root, trackedFiles) {
  const counts = new Map();
  trackedFiles.forEach((file) => {
    if (fileCap(file) === null) return;
    const absolute = resolve(root, file);
    if (existsSync(absolute)) counts.set(file, countLines(readFileSync(absolute, "utf8")));
  });
  return counts;
}

function readBaseline(baselinePath) {
  if (!existsSync(baselinePath)) return {};
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(baselinePath, "utf8"));
  } catch (error) {
    throw new Error(
      `${FILE_SIZE_BASELINE_PATH} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${FILE_SIZE_BASELINE_PATH} must be an object of path to line count`);
  }
  const baseline = {};
  Object.entries(parsed).forEach(([file, value]) => {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      throw new Error(
        `${FILE_SIZE_BASELINE_PATH}: entry "${file}" must be a positive integer line count`,
      );
    }
    baseline[file] = value;
  });
  return baseline;
}

function writeBaseline(baselinePath, entries) {
  const ordered = Object.fromEntries(
    Object.entries(entries).sort(([left], [right]) => left.localeCompare(right)),
  );
  mkdirSync(dirname(baselinePath), { recursive: true });
  writeFileSync(baselinePath, `${JSON.stringify(ordered, null, 2)}\n`, "utf8");
}

function checkViolations(lineCounts, baseline) {
  const violations = [];
  lineCounts.forEach((lines, file) => {
    const cap = fileCap(file);
    if (cap === null || lines <= cap) return;
    const recorded = baseline[file];
    if (recorded === undefined) {
      violations.push(
        `${file}: ${lines} lines exceeds cap ${cap} and is not in ${FILE_SIZE_BASELINE_PATH}`,
      );
    } else if (lines > recorded) {
      violations.push(`${file}: ${lines} lines grew beyond baseline ${recorded} (cap ${cap})`);
    } else if (lines < recorded) {
      violations.push(
        `${file}: ${lines} lines shrank below baseline ${recorded}; lower the baseline with npm run size:check -- --write-baseline (cap ${cap})`,
      );
    }
  });
  Object.entries(baseline).forEach(([file, recorded]) => {
    const cap = fileCap(file);
    const lines = lineCounts.get(file);
    if (cap === null) {
      violations.push(
        `${file}: baseline entry is not a guarded file; remove the entry with npm run size:check -- --write-baseline`,
      );
    } else if (lines === undefined) {
      violations.push(
        `${file}: baseline entry is missing or untracked; remove the entry with npm run size:check -- --write-baseline (recorded ${recorded}, cap ${cap})`,
      );
    } else if (lines <= cap) {
      violations.push(
        `${file}: ${lines} lines no longer exceeds cap ${cap}; remove the entry with npm run size:check -- --write-baseline (recorded ${recorded})`,
      );
    }
  });
  return violations;
}

function planBaselineWrite({ hadBaseline, baseline, lineCounts, options }) {
  const refusals = [];
  const changes = [];
  const next = {};
  if (!hadBaseline) {
    if (options.allowGrowth !== null) {
      refusals.push(
        `--allow-growth path "${options.allowGrowth}" is not in the existing ${FILE_SIZE_BASELINE_PATH}`,
      );
    } else {
      lineCounts.forEach((lines, file) => {
        const cap = fileCap(file);
        if (cap !== null && lines > cap) next[file] = lines;
      });
    }
    return { refusals, changes, next };
  }

  let allowGrowthBefore = null;
  if (options.allowGrowth !== null) {
    const recorded = baseline[options.allowGrowth];
    const lines = lineCounts.get(options.allowGrowth);
    const cap = fileCap(options.allowGrowth);
    if (recorded === undefined) {
      refusals.push(
        `--allow-growth path "${options.allowGrowth}" is not in the existing ${FILE_SIZE_BASELINE_PATH}`,
      );
    } else if (lines === undefined || cap === null) {
      refusals.push(`--allow-growth path "${options.allowGrowth}" is not a tracked guarded file`);
    } else if (lines <= cap) {
      refusals.push(
        `--allow-growth path "${options.allowGrowth}" is ${lines} lines, at or under cap ${cap}`,
      );
    } else if (lines <= recorded) {
      refusals.push(
        `--allow-growth path "${options.allowGrowth}" has not grown beyond its baseline ${recorded}`,
      );
    } else {
      allowGrowthBefore = recorded;
    }
  }

  lineCounts.forEach((lines, file) => {
    const cap = fileCap(file);
    if (cap === null || lines <= cap) return;
    const recorded = baseline[file];
    if (recorded === undefined) {
      refusals.push(
        `${file}: ${lines} lines exceeds cap ${cap}; new over-cap files cannot be added to the baseline`,
      );
      return;
    }
    if (lines > recorded) {
      if (options.allowGrowth === file) {
        next[file] = lines;
        changes.push(`${file}: ${recorded} -> ${lines} (${options.reason})`);
      } else {
        refusals.push(
          `${file}: ${lines} lines would raise baseline ${recorded} (cap ${cap}); use --allow-growth ${file} --reason "<batch and justification>"`,
        );
      }
      return;
    }
    next[file] = lines;
    if (lines < recorded) changes.push(`${file}: ${recorded} -> ${lines} (lowered)`);
  });

  Object.entries(baseline).forEach(([file, recorded]) => {
    const lines = lineCounts.get(file);
    const cap = fileCap(file);
    if (lines !== undefined && cap !== null && lines > cap) return;
    changes.push(`${file}: removed (was ${recorded})`);
  });

  return { refusals, changes, next, allowGrowthBefore };
}

/**
 * Evaluate (or rewrite) the file-size guard for `root`. Returns a structured
 * result without printing; the CLI wrapper below prints it and exits.
 */
export function checkFileSizes(options = {}) {
  const root = resolve(options.root ?? process.cwd());
  const args = parseArguments(options.argv ?? process.argv.slice(2));
  const baselinePath = resolve(root, FILE_SIZE_BASELINE_PATH);
  const hadBaseline = existsSync(baselinePath);
  const baseline = readBaseline(baselinePath);
  const lineCounts = readLineCounts(root, readTrackedFiles(root));
  const common = {
    allowGrowth: args.allowGrowth,
    reason: args.reason,
    allowGrowthBefore: args.allowGrowth === null ? null : (baseline[args.allowGrowth] ?? null),
    writeRequested: args.writeBaseline,
  };

  if (!args.writeBaseline) {
    const violations = checkViolations(lineCounts, baseline);
    return {
      ...common,
      ok: violations.length === 0,
      wroteBaseline: false,
      initial: false,
      violations,
      changes: [],
      baseline,
    };
  }
  const plan = planBaselineWrite({ hadBaseline, baseline, lineCounts, options: args });
  if (plan.refusals.length > 0) {
    return {
      ...common,
      ok: false,
      wroteBaseline: false,
      initial: !hadBaseline,
      violations: plan.refusals,
      changes: [],
      baseline,
    };
  }
  writeBaseline(baselinePath, plan.next);
  return {
    ...common,
    ok: true,
    wroteBaseline: true,
    initial: !hadBaseline,
    violations: [],
    changes: plan.changes,
    baseline: plan.next,
  };
}

function report(result) {
  if (!result.ok) {
    console.error("File size check failed:");
    result.violations.forEach((violation) => console.error(`  - ${violation}`));
    if (result.writeRequested) console.error(`${FILE_SIZE_BASELINE_PATH} was not modified.`);
    process.exitCode = 1;
    return;
  }
  const entries = Object.keys(result.baseline).length;
  if (!result.wroteBaseline) {
    console.log(
      `File size check passed: ${entries} baseline entries; guarded files tracked by git.`,
    );
    return;
  }
  if (result.initial) {
    console.log(
      `Wrote initial file-size baseline (${entries} entries) to ${FILE_SIZE_BASELINE_PATH}.`,
    );
    return;
  }
  if (result.allowGrowth !== null) {
    console.log(
      `Allowed growth: ${result.allowGrowth}: ${result.allowGrowthBefore} -> ${result.baseline[result.allowGrowth]} lines; reason: ${result.reason}`,
    );
  }
  result.changes
    .filter((change) => !result.allowGrowth || !change.startsWith(`${result.allowGrowth}:`))
    .forEach((change) => console.log(`  ${change}`));
  console.log(`Baseline updated (${entries} entries) in ${FILE_SIZE_BASELINE_PATH}.`);
}

function main(argv) {
  try {
    report(checkFileSizes({ root: process.cwd(), argv }));
  } catch (error) {
    console.error(
      `File size check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] === undefined ? null : resolve(process.argv[1]).toLowerCase();
if (invokedPath !== null && fileURLToPath(import.meta.url).toLowerCase() === invokedPath) {
  main(process.argv.slice(2));
}
