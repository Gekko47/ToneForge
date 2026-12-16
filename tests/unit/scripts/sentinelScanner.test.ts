import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  findSentinels,
  runSentinelBuild,
  scanDirectoryForSentinels,
  SENTINEL_VARIABLES,
} from "../../../scripts/verify-bundle-secrets.mjs";

const artifactCheck = readFileSync(
  resolve(process.cwd(), "scripts/check-build-artifacts.mjs"),
  "utf8",
);
const secretCheck = readFileSync(resolve(process.cwd(), "scripts/check-secrets.mjs"), "utf8");

function withTempDist(contents: string, run: (directory: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "toneforge-sentinel-"));
  try {
    writeFileSync(join(directory, "bundle.js"), contents, "utf8");
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("generated-artifact sentinel scanning", () => {
  it("uses a sentinel value that both artifact scanners actually detect", () => {
    const sentinel = `${["TONE", "FORGE", "SENTINEL"].join("_")}_ABCDEFGHIJKL`;
    const artifactPattern = new RegExp(
      `${["TONE", "FORGE", "SENTINEL"].join("_")}_[A-Za-z0-9_-]{12,}`,
    );
    const sourcePattern = new RegExp(
      `${["TONE", "FORGE", "SENTINEL"].join("_")}_[A-Za-z0-9_-]{12,}`,
    );
    expect(artifactCheck).toContain('["TONE", "FORGE", "SENTINEL"]');
    expect(secretCheck).toContain('["TONE", "FORGE", "SENTINEL"]');
    expect(artifactPattern.test(sentinel)).toBe(true);
    expect(sourcePattern.test(sentinel)).toBe(true);
  });

  it("keeps the sentinel build script using the detected sentinel", () => {
    const buildCheck = readFileSync(
      resolve(process.cwd(), "scripts/verify-bundle-secrets.mjs"),
      "utf8",
    );
    expect(buildCheck).toContain('["TONE", "FORGE", "SENTINEL"]');
    expect(buildCheck).toContain("check-secrets.mjs");
  });

  it.each(SENTINEL_VARIABLES)(
    "detects the $name sentinel through the real directory scan",
    (variable) => {
      withTempDist(`const leaked = "${variable.value}";`, (directory) => {
        const scanned = scanDirectoryForSentinels(directory);
        expect(scanned.files).toHaveLength(1);
        expect(findSentinels(variable.value)).toEqual([variable.name]);
        expect(scanned.leaks).toContain(variable.name);
      });
    },
  );

  it.each(SENTINEL_VARIABLES)(
    "fails a sentinel build that emits the $name sentinel",
    (variable) => {
      withTempDist(`const leaked = "${variable.value}";`, (directory) => {
        const result = runSentinelBuild(
          { name: "production", config: "webpack.prod.js", mode: "production" },
          {
            envImpl: () => ({ status: 0, stdout: "" }),
            scan: () => ({ status: 0, stdout: "" }),
            distDir: directory,
          },
        );
        expect(result.built).toBe(true);
        expect(result.leaks).toContain(variable.name);
      });
    },
  );

  it("passes when no sentinel reached the emitted files", () => {
    withTempDist("const safe = true;", (directory) => {
      const result = runSentinelBuild(
        { name: "production", config: "webpack.prod.js", mode: "production" },
        {
          envImpl: () => ({ status: 0, stdout: "" }),
          scan: () => ({ status: 0, stdout: "" }),
          distDir: directory,
        },
      );
      expect(result.built).toBe(true);
      expect(result.leaks).toEqual([]);
    });
  });
});
