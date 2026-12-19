import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = resolve(process.cwd(), "scripts/check-file-sizes.mjs");
const BASELINE = "scripts/file-size-baseline.json";

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function lines(count: number, prefix = "line"): string {
  return `${Array.from({ length: count }, (_, index) => `${prefix} ${index}`).join("\n")}\n`;
}

function makeRepo(files: Record<string, string>, baseline?: Record<string, number>): string {
  const root = mkdtempSync(join(tmpdir(), "toneforge-file-sizes-"));
  roots.push(root);
  const entries = { ...files };
  if (baseline !== undefined) {
    entries[BASELINE] = `${JSON.stringify(baseline, null, 2)}\n`;
  }
  Object.entries(entries).forEach(([relative, content]) => {
    const absolute = join(root, relative);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
  });
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["add", "--all"], { cwd: root });
  return root;
}

function runCheck(root: string, args: string[] = []) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function baselineOf(root: string): Record<string, number> {
  return JSON.parse(readFileSync(join(root, BASELINE), "utf8")) as Record<string, number>;
}

function baselineDigits(root: string): string {
  return readFileSync(join(root, BASELINE), "utf8");
}

describe("check-file-sizes caps", () => {
  it("holds each guarded path to its own cap and reports path, lines and cap", () => {
    const root = makeRepo({
      "src/at-cap.ts": lines(400),
      "src/over-cap.ts": lines(401),
      "tests/unit/at-cap.test.ts": lines(500),
      "tests/unit/over-cap.test.ts": lines(501),
      "tests/fixtures/at-cap.ts": lines(600),
      "tests/fixtures/over-cap.ts": lines(601),
      "scripts/at-cap.mjs": lines(400),
      "scripts/over-cap.mjs": lines(401),
      "docs/unrelated.ts": lines(700),
    });

    const result = runCheck(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `src/over-cap.ts: 401 lines exceeds cap 400 and is not in ${BASELINE}`,
    );
    expect(result.stderr).toContain("tests/unit/over-cap.test.ts: 501 lines exceeds cap 500");
    expect(result.stderr).toContain("tests/fixtures/over-cap.ts: 601 lines exceeds cap 600");
    expect(result.stderr).toContain(
      `scripts/over-cap.mjs: 401 lines exceeds cap 400 and is not in ${BASELINE}`,
    );
    expect(result.stderr).not.toContain("at-cap.ts");
    expect(result.stderr).not.toContain("at-cap.test.ts");
    expect(result.stderr).not.toContain("at-cap.mjs");
    expect(result.stderr).not.toContain("docs/unrelated.ts");
  });

  it("passes a clean tree at the caps", () => {
    const root = makeRepo({
      "src/at-cap.ts": lines(400),
      "tests/unit/at-cap.test.ts": lines(500),
      "tests/fixtures/at-cap.ts": lines(600),
      "scripts/at-cap.mjs": lines(400),
    });

    const result = runCheck(root);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("File size check passed");
  });

  it("records a new over-cap file in the initial baseline, then passes", () => {
    const root = makeRepo({ "src/over.ts": lines(401), "src/fine.ts": lines(400) });

    const write = runCheck(root, ["--write-baseline"]);

    expect(write.status).toBe(0);
    expect(write.stdout).toContain("Wrote initial file-size baseline (1 entries)");
    expect(baselineOf(root)).toEqual({ "src/over.ts": 401 });
    expect(runCheck(root).status).toBe(0);
  });
});

describe("check-file-sizes baseline ratchet", () => {
  it("fails a baselined file that grows beyond its recorded count", () => {
    const root = makeRepo({ "src/rules/grown.ts": lines(405) }, { "src/rules/grown.ts": 401 });

    const result = runCheck(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "src/rules/grown.ts: 405 lines grew beyond baseline 401 (cap 400)",
    );
    expect(baselineOf(root)).toEqual({ "src/rules/grown.ts": 401 });
  });

  it("prompts a lower baseline for a shrink and lowers it with --write-baseline", () => {
    const root = makeRepo({ "src/rules/shrunk.ts": lines(402) }, { "src/rules/shrunk.ts": 405 });

    const check = runCheck(root);
    expect(check.status).toBe(1);
    expect(check.stderr).toContain("src/rules/shrunk.ts: 402 lines shrank below baseline 405");
    expect(check.stderr).toContain("lower the baseline");
    expect(check.stderr).toContain("--write-baseline");

    const write = runCheck(root, ["--write-baseline"]);
    expect(write.status).toBe(0);
    expect(write.stdout).toContain("src/rules/shrunk.ts: 405 -> 402 (lowered)");
    expect(baselineOf(root)).toEqual({ "src/rules/shrunk.ts": 402 });
    expect(runCheck(root).status).toBe(0);
  });

  it("fails a baseline entry whose file is missing and prompts removal", () => {
    const root = makeRepo({ "src/kept.ts": lines(400) }, { "src/gone.ts": 450 });

    const result = runCheck(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/gone.ts: baseline entry is missing or untracked");
    expect(result.stderr).toContain("remove the entry");
    expect(result.stderr).toContain("recorded 450");
  });

  it("fails a baseline entry whose file no longer exceeds its cap", () => {
    const root = makeRepo({ "src/back-to-cap.ts": lines(400) }, { "src/back-to-cap.ts": 405 });

    const result = runCheck(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "src/back-to-cap.ts: 400 lines no longer exceeds cap 400; remove the entry",
    );
    expect(runCheck(root, ["--write-baseline"]).status).toBe(0);
    expect(baselineOf(root)).toEqual({});
  });

  it("refuses to raise a baseline entry without the exact-path one-shot override", () => {
    const root = makeRepo({ "src/rules/grown.ts": lines(405) }, { "src/rules/grown.ts": 401 });
    const before = baselineDigits(root);

    const result = runCheck(root, ["--write-baseline"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "src/rules/grown.ts: 405 lines would raise baseline 401 (cap 400)",
    );
    expect(baselineDigits(root)).toBe(before);
  });

  it("raises one baselined path with --allow-growth and prints before/after and reason", () => {
    const root = makeRepo({ "src/rules/grown.ts": lines(405) }, { "src/rules/grown.ts": 401 });

    const result = runCheck(root, [
      "--write-baseline",
      "--allow-growth",
      "src/rules/grown.ts",
      "--reason",
      "Batch 17 D9 wiring",
    ]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      "Allowed growth: src/rules/grown.ts: 401 -> 405 lines; reason: Batch 17 D9 wiring",
    );
    expect(baselineOf(root)).toEqual({ "src/rules/grown.ts": 405 });
    expect(runCheck(root).status).toBe(0);
  });

  it("refuses an override with a missing or blank reason", () => {
    const root = makeRepo({ "src/rules/grown.ts": lines(405) }, { "src/rules/grown.ts": 401 });

    const missing = runCheck(root, ["--write-baseline", "--allow-growth", "src/rules/grown.ts"]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("--allow-growth requires --reason");

    const blank = runCheck(root, [
      "--write-baseline",
      "--allow-growth",
      "src/rules/grown.ts",
      "--reason",
      "   ",
    ]);
    expect(blank.status).toBe(1);
    expect(blank.stderr).toContain("non-empty justification");
  });

  it("refuses wildcard and non-baselined growth paths", () => {
    const root = makeRepo(
      { "src/rules/grown.ts": lines(405), "src/other.ts": lines(401) },
      { "src/rules/grown.ts": 401 },
    );

    const wildcard = runCheck(root, [
      "--write-baseline",
      "--allow-growth",
      "src/*.ts",
      "--reason",
      "wildcard",
    ]);
    expect(wildcard.status).toBe(1);
    expect(wildcard.stderr).toContain("wildcard or empty path");

    const wrong = runCheck(root, [
      "--write-baseline",
      "--allow-growth",
      "src/other.ts",
      "--reason",
      "not baselined",
    ]);
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain(
      `--allow-growth path "src/other.ts" is not in the existing ${BASELINE}`,
    );

    const noWrite = runCheck(root, [
      "--allow-growth",
      "src/rules/grown.ts",
      "--reason",
      "needs write-baseline",
    ]);
    expect(noWrite.status).toBe(1);
    expect(noWrite.stderr).toContain("--allow-growth requires --write-baseline");
  });

  it("leaves the baseline untouched when a second path would also grow", () => {
    const root = makeRepo(
      { "src/a.ts": lines(405), "src/b.ts": lines(403) },
      { "src/a.ts": 401, "src/b.ts": 401 },
    );
    const before = baselineDigits(root);

    const result = runCheck(root, [
      "--write-baseline",
      "--allow-growth",
      "src/a.ts",
      "--reason",
      "only a may grow",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/b.ts: 403 lines would raise baseline 401");
    expect(result.stderr).toContain(`${BASELINE} was not modified`);
    expect(baselineDigits(root)).toBe(before);
  });

  it("refuses to add a new over-cap path through --write-baseline", () => {
    const root = makeRepo(
      { "src/known.ts": lines(401), "src/new.ts": lines(402) },
      { "src/known.ts": 401 },
    );

    const result = runCheck(root, ["--write-baseline"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "src/new.ts: 402 lines exceeds cap 400; new over-cap files cannot be added",
    );
    expect(baselineOf(root)).toEqual({ "src/known.ts": 401 });
  });

  it("fails cleanly on malformed baseline JSON and unknown arguments", () => {
    const malformed = makeRepo({ "src/fine.ts": lines(10) });
    mkdirSync(join(malformed, "scripts"), { recursive: true });
    writeFileSync(join(malformed, BASELINE), "{ not json", "utf8");
    execFileSync("git", ["add", "--all"], { cwd: malformed });

    const badJson = runCheck(malformed);
    expect(badJson.status).toBe(1);
    expect(badJson.stderr).toContain(`${BASELINE} is not valid JSON`);

    const clean = makeRepo({ "src/fine.ts": lines(10) });
    const unknown = runCheck(clean, ["--unexpected"]);
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain("Unknown argument: --unexpected");
  });
});
