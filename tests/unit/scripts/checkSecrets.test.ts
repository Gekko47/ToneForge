import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const scriptSource = resolve(process.cwd(), "scripts/check-secrets.mjs");

/*
 * The scanner derives its scan root from its own location, so the test copies
 * the real script into a temporary root and runs it there. Fixture secrets are
 * assembled at runtime: a literal in this file would trip the repository scan.
 */
function runSecretScan(files: Record<string, string>): SpawnSyncReturns<string> {
  const root = mkdtempSync(join(tmpdir(), "toneforge-secrets-"));
  try {
    mkdirSync(join(root, "scripts"));
    copyFileSync(scriptSource, join(root, "scripts", "check-secrets.mjs"));
    for (const [name, contents] of Object.entries(files)) {
      writeFileSync(join(root, name), contents, "utf8");
    }
    return spawnSync(process.execPath, [join(root, "scripts", "check-secrets.mjs")], {
      encoding: "utf8",
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const sentinel = ["TONE", "FORGE", "SENTINEL"].join("_");

describe("check-secrets script", () => {
  it("passes when no fixture contains a secret pattern", () => {
    const result = runSecretScan({
      "clean.ts": 'export const value = "nothing sensitive here";\n',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Secret scan passed.");
    expect(result.stderr).toBe("");
  });

  it.each([
    ["OpenAI-style sk key", ["sk", "A".repeat(24)].join("-")],
    ["pk key", ["pk", "B".repeat(24)].join("-")],
    ["rk key", ["rk", "C".repeat(24)].join("-")],
    ["webhook signing secret", ["whsec", "D".repeat(24)].join("_")],
    ["Google API key", ["AI", "za", "E".repeat(30)].join("")],
    ["AWS access key id", ["AK", "IA", "F".repeat(16)].join("")],
    ["PEM private key header", ["-----BEGIN", "PRIVATE KEY-----"].join(" ")],
    ["sentinel token", `${sentinel}_${"G".repeat(12)}`],
  ])("fails with exit code 1 when a fixture contains an %s", (_label, secret) => {
    const result = runSecretScan({ "fixture.ts": `export const value = "${secret}";\n` });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Secret scan failed:");
    expect(result.stderr).toContain("fixture.ts contains a likely secret pattern");
  });
});
