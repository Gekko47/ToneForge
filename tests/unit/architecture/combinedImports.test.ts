import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";
import { analysisImports } from "../../helpers/moduleImports";

/**
 * D17: `analysis/combined` is a pure coordinator that may import only explicit
 * pure contract files with `import type`. ESLint cannot tell a type-only import
 * from a runtime one, so this source scan treats the explicit allowlist as
 * authoritative; the lint probes prove the engine/barrel paths are rejected.
 */
const COMBINED_DIR = resolve(process.cwd(), "src/analysis/combined");
const COMBINED_PENDING_BATCH = 55;

const ALLOWED_CONTRACT_FILES = new Set([
  "src/analysis/structure/types.ts",
  "src/analysis/tone/contracts/dimensions.ts",
  "src/analysis/tone/contracts/observation.ts",
  "src/analysis/tone/contracts/baseline.ts",
  "src/analysis/tone/contracts/issue.ts",
  "src/analysis/tone/contracts/report.ts",
  "src/analysis/tone/contracts/request.ts",
  "src/analysis/tone/contracts/stance.ts",
  "src/analysis/consistency/contracts/report.ts",
  "src/analysis/consistency/contracts/checkIds.ts",
  "src/analysis/consistency/contracts/evaluation.ts",
  "src/analysis/consistency/contracts/verdict.ts",
  "src/analysis/consistency/contracts/coverageCategories.ts",
  "src/analysis/deterministic/contracts.ts",
]);

function combinedSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) return combinedSourceFiles(full);
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({
    cwd: process.cwd(),
    overrideConfigFile: "eslint.config.mjs",
  });
});

async function boundaryMessages(filePath: string, source: string) {
  const [result] = await eslint.lintText(source, { filePath, warnIgnored: false });
  return (result?.messages ?? []).filter(
    (message) =>
      message.ruleId === "no-restricted-imports" ||
      message.ruleId === "no-restricted-syntax" ||
      message.ruleId === "toneforge/canonical-import-specifier",
  );
}

describe("analysis/combined contract-only imports (D17)", () => {
  it("records the source scan as explicitly pending until Batch 55 while absent", () => {
    if (!existsSync(COMBINED_DIR)) {
      expect({ status: "pending", batch: COMBINED_PENDING_BATCH }).toEqual({
        status: "pending",
        batch: 55,
      });
      return;
    }
    const files = combinedSourceFiles(COMBINED_DIR);
    expect(files.length).toBeGreaterThan(0);
  });

  it("allows only type-only imports from the explicit contract-file allowlist", () => {
    if (!existsSync(COMBINED_DIR)) {
      expect(COMBINED_PENDING_BATCH).toBe(55);
      return;
    }
    for (const file of combinedSourceFiles(COMBINED_DIR)) {
      const relativePath = file.replace(/\\/g, "/").slice(process.cwd().length + 1);
      const source = readFileSync(file, "utf8");
      for (const entry of analysisImports(relativePath, source)) {
        expect(entry.dynamic, `${relativePath}: dynamic ${entry.specifier}`).toBe(false);
        expect(entry.typeOnly, `${relativePath}: non-type import ${entry.specifier}`).toBe(true);
        expect(
          entry.resolved !== null && ALLOWED_CONTRACT_FILES.has(entry.resolved),
          `${relativePath}: ${entry.specifier} -> ${entry.resolved}`,
        ).toBe(true);
      }
    }
  });

  it("lints every allowlisted contract-file import clean", async () => {
    const probes = [
      "../structure/types",
      "../tone/contracts/dimensions",
      "../tone/contracts/observation",
      "../tone/contracts/baseline",
      "../tone/contracts/issue",
      "../tone/contracts/report",
      "../tone/contracts/request",
      "../tone/contracts/stance",
      "../consistency/contracts/report",
      "../consistency/contracts/checkIds",
      "../consistency/contracts/evaluation",
      "../consistency/contracts/verdict",
      "../consistency/contracts/coverageCategories",
      "../deterministic/contracts",
      "@/analysis/tone/contracts/observation",
      "./localTypes",
    ];
    for (const specifier of probes) {
      const messages = await boundaryMessages(
        "src/analysis/combined/probe.ts",
        `import type { X } from ${JSON.stringify(specifier)};\nexport type Y = X;\n`,
      );
      expect(messages, specifier).toEqual([]);
    }
  });

  it("rejects runtime engine, barrel and non-contract imports", async () => {
    const forbidden = [
      "../structure/buildStructure",
      "../structure/buildConsistencyDocument",
      "../structure/exclusions",
      "../structure/sentences",
      "../structure/index",
      "../structure",
      "../tone/toneEngine",
      "../tone/model/profile",
      "../tone/measure/features",
      "../tone/compare/departures",
      "../tone/segment/sections",
      "../tone/baseline/document",
      "../tone/recheck/local",
      "../tone/checkReplacement",
      "../tone/bridge",
      "../tone/preflight",
      "../tone/presentation/card",
      "../tone/index",
      "../tone/contracts",
      "../tone/contracts/index",
      "../tone",
      "../consistency/indexedEngine",
      "../consistency/issues",
      "../consistency/extraction/batchExtractor",
      "../consistency/candidates/registry",
      "../consistency/comparison/diff",
      "../consistency/decision/plan",
      "../consistency/verification/gate",
      "../consistency/presentation/verdict",
      "../consistency/bridge",
      "../consistency/recheck/cache",
      "../consistency/index",
      "../consistency/contracts",
      "../consistency/contracts/index",
      "../consistency",
      "../deterministic/deterministicReviewEngine",
      "../deterministic",
      "../../ai/providers",
      "../../reformat/semanticApply",
      "../../word/documentReader",
      "@/analysis/structure/buildStructure",
      "@/analysis/tone/contracts/index",
    ];
    for (const specifier of forbidden) {
      const messages = await boundaryMessages(
        "src/analysis/combined/probe.ts",
        `import { x } from ${JSON.stringify(specifier)};\nexport const y = x;\n`,
      );
      expect(messages.length, specifier).toBeGreaterThan(0);
    }
  });

  it("rejects dynamic imports and the Office global inside combined", async () => {
    const dynamic = await boundaryMessages(
      "src/analysis/combined/probe.ts",
      'const p = import("../tone/toneEngine");\nexport const x = p;\n',
    );
    expect(dynamic.length).toBeGreaterThan(0);
    const office = await eslint.lintText("export const x = Office.context;\n", {
      filePath: "src/analysis/combined/probe.ts",
      warnIgnored: false,
    });
    expect(
      office[0]?.messages.some(
        (message) =>
          message.ruleId === "no-restricted-globals" && /Office\.js/.test(message.message),
      ),
    ).toBe(true);
  });
});
