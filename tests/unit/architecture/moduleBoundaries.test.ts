/**
 * Spec §27 gate 1: Deterministic Review makes zero LLM calls.
 *
 * The mechanism is an ESLint scope, not a runtime check, and a scope that no
 * test exercises is a scope that can be deleted without anything going red.
 * That is not hypothetical: the deterministic scope permitted `reformat/` and
 * `changes/` until this file existed, so a rule could have reached
 * `word/revisionAdapter` through the orchestrator — with every local change
 * looking correct and no test failing.
 *
 * Each case below lints a synthetic source at a path inside the boundary it is
 * testing, so the project's own flat config decides which block applies.
 * `lintText` is used rather than writing files, because a probe written into
 * `src/` is a probe that a crashed test leaves behind, and a leftover
 * `src/analysis/deterministic/probe.ts` would be indistinguishable from real
 * production code to every tool that reads the directory.
 *
 * A whole-project lint cannot stand in for this: a project with no violations
 * is indistinguishable from a project with no rules.
 */

import { existsSync } from "node:fs";
import { relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ESLint } from "eslint";
import ts from "typescript";
import { beforeAll, describe, expect, it } from "vitest";

interface FlatConfigEntry {
  rules?: Record<string, unknown>;
}

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({
    cwd: process.cwd(),
    // The project's own flat config, so this asserts the real scopes rather
    // than a copy of them that could drift.
    overrideConfigFile: "eslint.config.mjs",
  });
});

/** Every lint message for `source` as though it lived at `filePath`. */
async function lintMessages(filePath: string, source: string) {
  const [result] = await eslint.lintText(source, { filePath, warnIgnored: false });
  return result?.messages ?? [];
}

/** Boundary-rule messages (with rule IDs) for `source` as though at `filePath`. */
async function boundaryMessages(filePath: string, source: string) {
  return (await lintMessages(filePath, source)).filter(
    (message) =>
      message.ruleId === "no-restricted-imports" ||
      message.ruleId === "no-restricted-syntax" ||
      message.ruleId === "toneforge/canonical-import-specifier",
  );
}

/** Lint `source` as though it lived at `filePath`, and return boundary errors. */
async function boundaryViolations(filePath: string, source: string): Promise<string[]> {
  return (await boundaryMessages(filePath, source)).map((message) => message.message);
}

/** Resolve `specifier` from `filePath` the way the TypeScript bundler does. */
function resolveSpecifier(filePath: string, specifier: string): string | null {
  const resolved = ts.resolveModuleName(
    specifier,
    resolve(process.cwd(), filePath),
    { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
    ts.sys,
  ).resolvedModule?.resolvedFileName;
  return resolved ? relative(process.cwd(), resolved).replace(/\\/g, "/") : null;
}

describe("the ESLint boundary scopes are live", () => {
  it("refuses a provider import inside the preservation validator", async () => {
    // The validator's whole claim is that it runs before any provider is
    // consulted, and must keep working when none is configured. A scope no test
    // exercises is a scope that can be deleted without anything going red, which
    // is exactly what happened to the deterministic scope before this file
    // existed.
    const messages = await boundaryViolations(
      "src/analysis/semantic/preservationValidator.ts",
      'import { registry } from "../../ai/providers";\nexport const x = registry;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay local and offline/);
  });

  it("refuses a Word import inside the preservation validator", async () => {
    // A validator that could read the document it is judging a change to would
    // be judging it against something other than the text it was given.
    const messages = await boundaryViolations(
      "src/analysis/semantic/protectedFacts.ts",
      'import { getDocumentSnapshot } from "../../word/documentReader";\nexport const x = getDocumentSnapshot;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay local and offline/);
  });

  it("allows the validator to import its own siblings", async () => {
    // The scope has to be narrow enough to forbid the network and the host
    // without becoming so narrow that the module cannot be written.
    const messages = await boundaryViolations(
      "src/analysis/semantic/preservationValidator.ts",
      'import { extractProtectedFacts } from "./protectedFacts";\nexport const x = extractProtectedFacts;\n',
    );
    expect(messages).toEqual([]);
  });

  it("refuses a provider import inside the deterministic engine", async () => {
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { registry } from "../../ai/providers";\nexport const x = registry;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("refuses the revision adapter inside the deterministic engine", async () => {
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { applyChangePlan } from "../../word/revisionAdapter";\nexport const x = applyChangePlan;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("refuses a Word import inside the deterministic engine, by directory", async () => {
    // The bare form is the interesting one: it resolves through the directory's
    // index to the same module, and a subpath-only glob would let it through.
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { getDocumentSnapshot } from "../../word";\nexport const x = getDocumentSnapshot;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("refuses the orchestrator inside the deterministic engine", async () => {
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { reformatDocument } from "../../reformat/orchestrator";\nexport const x = reformatDocument;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("refuses the planner inside the deterministic engine", async () => {
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { planChanges } from "../../changes/planner";\nexport const x = planChanges;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("refuses the pane router inside the deterministic engine", async () => {
    const messages = await boundaryViolations(
      "src/analysis/deterministic/probe.ts",
      'import { PaneRouter } from "../../taskpane/shell/PaneRouter";\nexport const x = PaneRouter;\n',
    );
    expect(messages.join(" ")).toMatch(/must stay deterministic/);
  });

  it("retires the old Dashboard path rather than keeping a second router", () => {
    // The negative fixture above names the real module; if the old path still
    // existed, a boundary test could pass against a copy nobody imports.
    expect(existsSync(resolve(process.cwd(), "src/taskpane/pages/Dashboard.tsx"))).toBe(false);
  });

  it("refuses a provider import inside a deterministic rule", async () => {
    const messages = await boundaryViolations(
      "src/rules/probe.ts",
      'import { registry } from "../ai/providers";\nexport const x = registry;\n',
    );
    expect(messages.join(" ")).toMatch(/rules\/ must stay deterministic/);
  });

  it("refuses a Word import inside a formatting engine", async () => {
    const messages = await boundaryViolations(
      "src/formatting/probe.ts",
      'import { getDocumentSnapshot } from "../word/documentReader";\nexport const x = getDocumentSnapshot;\n',
    );
    expect(messages.join(" ")).toMatch(/formatting\/ must stay deterministic/);
  });

  it("refuses a Word import inside the domain model", async () => {
    const messages = await boundaryViolations(
      "src/core/domain/probe.ts",
      'import { getDocumentSnapshot } from "../../word/documentReader";\nexport const x = getDocumentSnapshot;\n',
    );
    expect(messages.join(" ")).toMatch(/core\/domain must stay Office-free/);
  });

  it("refuses the analysis engine inside the planner", async () => {
    const messages = await boundaryViolations(
      "src/changes/probe.ts",
      'import { runDeterministicReview } from "../analysis/deterministic/deterministicReviewEngine";\nexport const x = runDeterministicReview;\n',
    );
    expect(messages.join(" ")).toMatch(/changes\/ must stay pure/);
  });

  it("refuses the rules engine inside the planner, by directory", async () => {
    const messages = await boundaryViolations(
      "src/changes/probe.ts",
      'import { findTypographyIssues } from "../rules";\nexport const x = findTypographyIssues;\n',
    );
    expect(messages.join(" ")).toMatch(/changes\/ must stay pure/);
  });

  it("refuses the revision adapter inside the task pane", async () => {
    const messages = await boundaryViolations(
      "src/taskpane/probe.ts",
      'import { applyChangePlan } from "../word/revisionAdapter";\nexport const x = applyChangePlan;\n',
    );
    expect(messages.join(" ")).toMatch(/must not import revisionAdapter directly/);
  });

  it("refuses the word directory index inside the task pane", async () => {
    const messages = await boundaryViolations(
      "src/taskpane/probe.ts",
      'import { getDocumentSnapshot } from "../word/index";\nexport const x = getDocumentSnapshot;\n',
    );
    expect(messages.join(" ")).toMatch(/must not import revisionAdapter directly/);
  });

  it("does not re-export the mutation path from the word barrel", async () => {
    const barrel = await import("node:fs").then((fs) =>
      fs.readFileSync(resolve(process.cwd(), "src/word/index.ts"), "utf8"),
    );
    expect(barrel).not.toContain("applyChangePlan");
    expect(barrel).not.toContain("validatePlanBeforeApply");
  });

  it("refuses a semantic engine import reachable through changes or reformat", async () => {
    for (const specifier of [
      "../../changes/planner",
      "../../reformat/orchestrator",
      "../../word",
      "../../taskpane/shell/PaneRouter",
    ]) {
      const messages = await boundaryViolations(
        "src/analysis/semantic/probe.ts",
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(/analysis\/semantic\/ must not reach/);
    }
  });

  it("refuses the analysis barrel and rules from the profiler", async () => {
    for (const specifier of [
      "../analysis",
      "../analysis/",
      "../analysis/index",
      "../analysis/index/",
      "../rules",
    ]) {
      const messages = await boundaryViolations(
        "src/style/profiler.ts",
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(/semantic profiler may reach/);
    }
  });

  it("allows the profiler to import its sanctioned analysis/semantic subpath", async () => {
    expect(
      await boundaryViolations(
        "src/style/profiler.ts",
        'import { parseSemanticStyleExtraction } from "../analysis/semantic/semanticStyleExtraction";\nexport const x = parseSemanticStyleExtraction;\n',
      ),
    ).toEqual([]);
  });

  it("refuses the analysis barrel and rules from the sanctioned engines", async () => {
    for (const { filePath, message } of [
      {
        filePath: "src/analysis/consistency/probe.ts",
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        message: /analysis\/semantic\/ must not reach/,
      },
    ]) {
      for (const specifier of [
        "..",
        "../",
        "../index",
        "../../analysis",
        "../../analysis/",
        "../../analysis/index",
        "../../rules",
      ]) {
        const messages = await boundaryViolations(
          filePath,
          `import { x } from "${specifier}";\nexport const y = x;\n`,
        );
        expect(messages.join(" ")).toMatch(message);
      }
    }
  });

  it("allows internal subpath imports inside the sanctioned engines", async () => {
    expect(
      await boundaryViolations(
        "src/analysis/consistency/probe.ts",
        'import type { ConsistencyReport } from "./contracts/report";\nexport type X = ConsistencyReport;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/analysis/semantic/probe.ts",
        'import type { SemanticReviewResult } from "./contracts";\nexport type X = SemanticReviewResult;\n',
      ),
    ).toEqual([]);
  });

  it("keeps the semantic restrictions on all three real preservation files", async () => {
    const filePaths = [
      "src/analysis/semantic/protectedFacts.ts",
      "src/analysis/semantic/qualifiers.ts",
      "src/analysis/semantic/preservationValidator.ts",
    ];
    for (const filePath of filePaths) {
      for (const { specifier, resolved } of [
        { specifier: "..", resolved: "src/analysis/index.ts" },
        { specifier: "../", resolved: "src/analysis/index.ts" },
        { specifier: "../index", resolved: "src/analysis/index.ts" },
        { specifier: "../../analysis", resolved: "src/analysis/index.ts" },
        { specifier: "../../analysis/index", resolved: "src/analysis/index.ts" },
        { specifier: "../../rules", resolved: "src/rules/index.ts" },
        { specifier: "../../rules/typography", resolved: "src/rules/typography.ts" },
      ]) {
        expect(resolveSpecifier(filePath, specifier)).toBe(resolved);
        const messages = await boundaryViolations(
          filePath,
          `import { x } from "${specifier}";\nexport const y = x;\n`,
        );
        expect(messages.join(" ")).toMatch(/must stay local and offline/);
      }
      for (const specifier of ["./protectedFacts", "../../shared/utils/text"]) {
        const messages = await boundaryViolations(
          filePath,
          `import { x } from "${specifier}";\nexport const y = x;\n`,
        );
        expect(messages).toEqual([]);
      }
    }
  });

  it("blocks dot-segment specifiers that normalize into restricted modules", async () => {
    const cases = [
      {
        filePath: "src/style/profiler.ts",
        specifier: "../analysis/semantic/..",
        resolved: "src/analysis/index.ts",
        message: /semantic profiler may reach/,
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../consistency/../index",
        resolved: "src/analysis/index.ts",
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../consistency/..",
        resolved: "src/analysis/index.ts",
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier: "../semantic/../index",
        resolved: "src/analysis/index.ts",
        message: /analysis\/semantic\/ must not reach/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        specifier: "../word/./revisionAdapter",
        resolved: "src/word/revisionAdapter.ts",
        message: /Non-canonical import specifier/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        specifier: "../word/.",
        resolved: "src/word/index.ts",
        message: /Non-canonical import specifier/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        specifier: "../word/./index",
        resolved: "src/word/index.ts",
        message: /Non-canonical import specifier/,
      },
      {
        filePath: "src/analysis/probe.ts",
        specifier: "../word/./revisionAdapter",
        resolved: "src/word/revisionAdapter.ts",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
      {
        filePath: "src/analysis/probe.ts",
        specifier: "../word/.",
        resolved: "src/word/index.ts",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
      {
        filePath: "src/analysis/probe.ts",
        specifier: "../word/./index",
        resolved: "src/word/index.ts",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
    ];
    for (const { filePath, specifier, resolved, message } of cases) {
      expect(resolveSpecifier(filePath, specifier)).toBe(resolved);
      const messages = await boundaryViolations(
        filePath,
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(message);
    }
  });

  it("still allows legitimate leading relative prefixes in restricted scopes", async () => {
    for (const { filePath, specifier } of [
      {
        filePath: "src/style/profiler.ts",
        specifier: "../analysis/semantic/semanticStyleExtraction",
      },
      { filePath: "src/analysis/consistency/probe.ts", specifier: "./contracts/report" },
      { filePath: "src/analysis/semantic/probe.ts", specifier: "./contracts" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word/documentReader" },
      { filePath: "src/analysis/probe.ts", specifier: "../word/documentReader" },
      { filePath: "src/analysis/coverage.ts", specifier: "./analysisContext" },
      { filePath: "src/analysis/semantic/preservationValidator.ts", specifier: "./protectedFacts" },
      {
        filePath: "src/analysis/semantic/preservationValidator.ts",
        specifier: "../../shared/utils/text",
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "@/analysis/consistency/contracts/report",
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../../rules/typography",
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../../formatting/analyzer",
      },
    ]) {
      const messages = await boundaryViolations(
        filePath,
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages).toEqual([]);
    }
  });

  it("rejects non-canonical specifier bypasses across restricted scopes", async () => {
    const cases = [
      // Reviewer-confirmed normalized-specifier bypasses.
      { filePath: "src/analysis/consistency/probe.ts", specifier: ".././" },
      { filePath: "src/analysis/consistency/probe.ts", specifier: "./../index" },
      { filePath: "src/analysis/semantic/probe.ts", specifier: ".././" },
      { filePath: "src/analysis/semantic/probe.ts", specifier: "./../index" },
      { filePath: "src/analysis/semantic/preservationValidator.ts", specifier: "./.." },
      { filePath: "src/analysis/semantic/preservationValidator.ts", specifier: ".././index" },
      {
        filePath: "src/analysis/semantic/preservationValidator.ts",
        specifier: "../../analysis//index",
      },
      {
        filePath: "src/analysis/semantic/preservationValidator.ts",
        specifier: "@/analysis//semantic/..",
      },
      { filePath: "src/style/profiler.ts", specifier: "../analysis//index" },
      { filePath: "src/style/profiler.ts", specifier: "../analysis/semantic//.." },
      { filePath: "src/taskpane/probe.ts", specifier: "../word//revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "@/word//revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word\\.\\revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word//index" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word//." },
      { filePath: "src/taskpane/probe.ts", specifier: "../word///revisionAdapter" },
      // Related alias, separator, dot-segment, and suffix spellings.
      { filePath: "src/taskpane/probe.ts", specifier: "@/word/./revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "@/word/../word/revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "@/word\\revisionAdapter" },
      { filePath: "src/taskpane/probe.ts", specifier: "@/./word/documentReader" },
      { filePath: "src/taskpane/probe.ts", specifier: "@/../word/documentReader" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word/index?x" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word?x" },
      { filePath: "src/taskpane/probe.ts", specifier: "../word/index#fragment" },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "@/analysis/consistency//contracts/report",
      },
      { filePath: "src/analysis/semantic/probe.ts", specifier: "@//analysis/semantic/contracts" },
      {
        filePath: "src/style/profiler.ts",
        specifier: "../analysis/semantic/./semanticStyleExtraction",
      },
      { filePath: "src/analysis/probe.ts", specifier: "../word\\documentReader" },
    ];
    for (const { filePath, specifier } of cases) {
      const messages = await boundaryMessages(
        filePath,
        `import { x } from ${JSON.stringify(specifier)};\nexport const y = x;\n`,
      );
      expect(
        messages.some(
          (message) =>
            message.ruleId === "toneforge/canonical-import-specifier" &&
            /Non-canonical import specifier/.test(message.message),
        ),
      ).toBe(true);
    }
  });

  it("rejects non-canonical specifiers in export, dynamic import, and import-equals forms", async () => {
    for (const source of [
      'export { x } from "../word//revisionAdapter";\n',
      'export * from "../word//revisionAdapter";\n',
      'const p = import("../word//revisionAdapter");\nexport const x = p;\n',
      'import x = require("../word/./revisionAdapter");\nexport { x };\n',
      'import x = require("../word//revisionAdapter");\nexport { x };\n',
    ]) {
      const messages = await boundaryMessages("src/taskpane/probe.ts", source);
      expect(
        messages.some(
          (message) =>
            message.ruleId === "toneforge/canonical-import-specifier" &&
            /Non-canonical import specifier/.test(message.message),
        ),
      ).toBe(true);
    }
  });

  it("keeps canonical-rule enforcement scoped to boundary-restricted scopes", async () => {
    expect(
      await boundaryMessages(
        "src/shared/utils/probe.ts",
        'import { x } from "../utils//text";\nexport const y = x;\n',
      ),
    ).toEqual([]);
  });

  it("uses a scope-neutral canonical message in the UI scope", async () => {
    const messages = await boundaryMessages(
      "src/taskpane/probe.ts",
      'import { x } from "../shared//utils";\nexport const y = x;\n',
    );
    const canonical = messages.filter(
      (message) => message.ruleId === "toneforge/canonical-import-specifier",
    );
    expect(canonical.length).toBeGreaterThan(0);
    expect(
      canonical.some((message) => /ui\/\* imports must use canonical/.test(message.message)),
    ).toBe(true);
    expect(canonical.every((message) => !/revisionAdapter/.test(message.message))).toBe(true);
  });

  it("rejects CommonJS require calls across boundary-restricted scopes", async () => {
    const cases = [
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = require("../word/revisionAdapter");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = require("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = module.require("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = module["require"]("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = module[`require`]("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = module?.require("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = module?.[`require`]("../word");\nexport { x };\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const x = require("react");\nexport { x };\n',
      },
      {
        filePath: "src/rules/probe.ts",
        source: 'const x = require("../ai/providers");\nexport { x };\n',
      },
      {
        filePath: "src/analysis/probe.ts",
        source: 'const x = require("../word");\nexport { x };\n',
      },
    ];
    for (const { filePath, source } of cases) {
      const messages = await boundaryMessages(filePath, source);
      expect(
        messages.some(
          (message) =>
            message.ruleId === "toneforge/canonical-import-specifier" &&
            /CommonJS require\(\)\/module\.require\(\) is not allowed/.test(message.message),
        ),
      ).toBe(true);
    }
  });

  it("rejects non-static dynamic imports in boundary-restricted scopes", async () => {
    const cases = [
      {
        filePath: "src/taskpane/probe.ts",
        source:
          'const name = "revisionAdapter";\nconst p = import(`../word/${name}`);\nexport const x = p;\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source:
          'const name = "revisionAdapter";\nconst p = import("../word/" + name);\nexport const x = p;\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const name = "revisionAdapter";\nconst p = import(name);\nexport const x = p;\n',
      },
      {
        filePath: "src/rules/probe.ts",
        source:
          'const name = "providers";\nconst p = import(`../ai/${name}`);\nexport const x = p;\n',
      },
    ];
    for (const { filePath, source } of cases) {
      const messages = await boundaryMessages(filePath, source);
      expect(
        messages.some(
          (message) =>
            message.ruleId === "toneforge/canonical-import-specifier" &&
            /Dynamic import\(\) must use a static string literal/.test(message.message),
        ),
      ).toBe(true);
    }
  });

  it("keeps static dynamic imports working and catches restricted static dynamic imports", async () => {
    for (const { filePath, source } of [
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const p = import("../shared/utils/text");\nexport const x = p;\n',
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: "const p = import(`./shell/PaneRouter`);\nexport const x = p;\n",
      },
      {
        filePath: "src/analysis/probe.ts",
        source: 'const p = import("../word/documentReader");\nexport const x = p;\n',
      },
    ]) {
      expect(await boundaryViolations(filePath, source)).toEqual([]);
    }

    for (const { filePath, source, message } of [
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const p = import("../word/revisionAdapter");\nexport const x = p;\n',
        message: /ui\/\* must not import revisionAdapter directly/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        source: 'const p = import("../word");\nexport const x = p;\n',
        message: /ui\/\* must not import revisionAdapter directly/,
      },
      {
        filePath: "src/rules/probe.ts",
        source: 'const p = import("../ai/providers");\nexport const x = p;\n',
        message: /rules\/ must stay deterministic/,
      },
      {
        filePath: "src/analysis/probe.ts",
        source: 'const p = import("../word");\nexport const x = p;\n',
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
    ]) {
      const messages = await boundaryMessages(filePath, source);
      expect(
        messages.some(
          (item) =>
            item.ruleId === "toneforge/canonical-import-specifier" &&
            /Restricted import/.test(item.message) &&
            message.test(item.message),
        ),
      ).toBe(true);
    }
  });

  it("enables the canonical rule with matching patterns in every boundary scope", async () => {
    const configUrl = pathToFileURL(resolve(process.cwd(), "eslint.config.mjs")).href;
    const configModule = (await import(configUrl)) as {
      default: readonly FlatConfigEntry[];
    };
    const boundaryEntries = configModule.default.filter((entry) =>
      Array.isArray(entry.rules?.["no-restricted-imports"]),
    );
    expect(boundaryEntries.length).toBe(26);
    for (const entry of boundaryEntries) {
      const canonical = entry.rules?.["toneforge/canonical-import-specifier"];
      expect(Array.isArray(canonical)).toBe(true);
      if (!Array.isArray(canonical)) continue;
      expect(canonical[0]).toBe("error");
      const options = canonical[1];
      expect(typeof options).toBe("object");
      expect(options).not.toBeNull();
      const patterns = (options as { patterns?: unknown }).patterns;
      expect(Array.isArray(patterns)).toBe(true);
      const restricted = entry.rules?.["no-restricted-imports"];
      const restrictedPatterns = Array.isArray(restricted)
        ? (restricted[1] as { patterns?: unknown } | undefined)?.patterns
        : undefined;
      expect(patterns).toEqual(restrictedPatterns);
    }
  });

  it("applies the canonical rule with the scope message to all 19 boundary scopes", async () => {
    const cases = [
      {
        filePath: "src/core/domain/probe.ts",
        specifier: "../word//documentReader",
        message: /core\/domain must stay Office-free/,
      },
      {
        filePath: "src/word/probe.ts",
        specifier: "../ai//providers",
        message: /word\/ must not depend on ai or ui/,
      },
      {
        filePath: "src/rules/probe.ts",
        specifier: "../ai//providers",
        message: /rules\/ must stay deterministic/,
      },
      {
        filePath: "src/formatting/probe.ts",
        specifier: "../word//documentReader",
        message: /formatting\/ must stay deterministic/,
      },
      {
        filePath: "src/style/probe.ts",
        specifier: "../ai//providers",
        message: /style\/ must stay deterministic/,
      },
      {
        filePath: "src/style/profiler.ts",
        specifier: "../analysis//index",
        message: /semantic profiler may reach/,
      },
      {
        filePath: "src/style/learnStyle.ts",
        specifier: "../ai//providers",
        message: /learnStyle may import/,
      },
      {
        filePath: "src/analysis/probe.ts",
        specifier: "../word//documentReader",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "../word//documentReader",
        message: /coverage must stay pure/,
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../../ai//providers",
        message: /must stay deterministic/,
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../../word//documentReader",
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier: "../../word//documentReader",
        message: /analysis\/semantic\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/preservationValidator.ts",
        specifier: "../../ai//providers",
        message: /must stay local and offline/,
      },
      {
        filePath: "src/changes/probe.ts",
        specifier: "../analysis//index",
        message: /changes\/ must stay pure/,
      },
      {
        filePath: "src/reformat/probe.ts",
        specifier: "../taskpane//shell/PaneRouter",
        message: /reformat\/ must not import ui or commands/,
      },
      {
        filePath: "src/ai/probe.ts",
        specifier: "../word//documentReader",
        message: /ai\/ must not depend on word or ui/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        specifier: "../shared//utils",
        message: /ui\/\* imports must use canonical/,
      },
      {
        filePath: "src/taskpane/troubleshooting/probe.ts",
        specifier: "../../word//documentReader",
        message: /taskpane\/troubleshooting must stay pure/,
      },
      {
        filePath: "src/analysis/incrementalCoordinator.ts",
        specifier: "./consistency//indexedEngine",
        message: /incremental coordinator must not reach the consistency or semantic/,
      },
    ];
    expect(cases).toHaveLength(19);
    for (const { filePath, specifier, message } of cases) {
      const messages = await boundaryMessages(
        filePath,
        `import { x } from ${JSON.stringify(specifier)};\nexport const y = x;\n`,
      );
      expect(
        messages.some(
          (item) =>
            item.ruleId === "toneforge/canonical-import-specifier" &&
            /Non-canonical import specifier/.test(item.message) &&
            message.test(item.message),
        ),
      ).toBe(true);
    }
  });

  it("refuses sibling engines and the analysis barrel from deterministic and coverage", async () => {
    const cases = [
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../semantic/semanticReviewEngine",
        message: /must stay deterministic.*sibling analysis engine/,
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../consistency/indexedEngine",
        message: /must stay deterministic.*sibling analysis engine/,
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../index",
        message: /must stay deterministic.*analysis barrel/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "./semantic/semanticReviewEngine",
        message: /coverage must stay pure.*sibling analysis engine/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "./consistency/indexedEngine",
        message: /coverage must stay pure.*sibling analysis engine/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "./index",
        message: /coverage must stay pure.*analysis barrel/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "../analysis",
        message: /coverage must stay pure.*analysis barrel/,
      },
      {
        filePath: "src/analysis/incrementalCoordinator.ts",
        specifier: "./consistency/indexedEngine",
        message: /incremental coordinator must not reach the consistency or semantic/,
      },
    ];
    for (const { filePath, specifier, message } of cases) {
      const messages = await boundaryViolations(
        filePath,
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(message);
    }
    expect(
      await boundaryViolations(
        "src/analysis/deterministic/probe.ts",
        'import type { AnalysisContext } from "../analysisContext";\nexport type X = AnalysisContext;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/analysis/coverage.ts",
        'import type { AnalysisContext } from "./analysisContext";\nexport type X = AnalysisContext;\n',
      ),
    ).toEqual([]);
  });

  it("refuses sibling analysis engines from the sanctioned engines", async () => {
    const cases = [
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../semantic/semanticReviewEngine",
        resolved: "src/analysis/semantic/semanticReviewEngine.ts",
        message: /analysis\/consistency\/ must not reach a sibling analysis engine/,
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../deterministic/coverage",
        resolved: "src/analysis/deterministic/coverage.ts",
        message: /analysis\/consistency\/ must not reach a sibling analysis engine/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier: "../consistency/index",
        resolved: "src/analysis/consistency/index.ts",
        message: /analysis\/semantic\/ must not reach a sibling analysis engine/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier: "../deterministic/coverage",
        resolved: "src/analysis/deterministic/coverage.ts",
        message: /analysis\/semantic\/ must not reach a sibling analysis engine/,
      },
    ];
    for (const { filePath, specifier, resolved, message } of cases) {
      expect(resolveSpecifier(filePath, specifier)).toBe(resolved);
      const messages = await boundaryViolations(
        filePath,
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(message);
    }
  });

  it("refuses rules and formatting from analysis/coverage", async () => {
    for (const specifier of ["../rules/typography", "../formatting/analyzer"]) {
      const messages = await boundaryViolations(
        "src/analysis/coverage.ts",
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(/coverage must stay pure/);
    }
    expect(
      await boundaryViolations(
        "src/analysis/coverage.ts",
        'import type { DocumentNode } from "../core/domain/DocumentSnapshot";\nexport type X = DocumentNode;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/analysis/deterministic/probe.ts",
        'import { findFormattingIssues } from "../../formatting/analyzer";\nexport const x = findFormattingIssues;\n',
      ),
    ).toEqual([]);
  });

  it("does not re-export the Word acquisition boundary from the analysis barrel", async () => {
    const barrel = await import("node:fs").then((fs) =>
      fs.readFileSync(resolve(process.cwd(), "src/analysis/index.ts"), "utf8"),
    );
    expect(barrel).not.toContain("acquireAnalysisContext");
    expect(barrel).not.toContain("analysisAcquisition");
  });

  it("refuses the consistency engine from a typing-path module", async () => {
    const messages = await boundaryViolations(
      "src/word/probe.ts",
      'import { checkConsistency } from "../analysis/consistency";\nexport const x = checkConsistency;\n',
    );
    expect(messages.join(" ")).toMatch(/must not call the consistency engine/);
  });

  /*
   * The bare-directory form of every restricted import, in one table.
   *
   * Each scope in `eslint.config.mjs` lists a bare form (`"../../word"`)
   * alongside its subpath form (`"../../word/documentReader"`) precisely because
   * a directory import resolves through the directory's index to the same module
   * and a subpath-only glob would not match it. That reasoning is stated in the
   * config, and stating it is not the same as checking it: a scope listing only
   * subpaths looks identical in review and is a hole exactly where a boundary is
   * easiest to cross.
   *
   * So this table is the mechanical half of the claim. Removing any one bare
   * pattern from the config fails the case that names it, and the failure says
   * which boundary lost its guard rather than that "no violations" — the
   * outcome a project with no restrictions also produces.
   *
   * Grouped by the scope that owns the restriction, and the whole group is
   * exercised for each restricted directory it names.
   */
  const BARE_DIRECTORY_CASES: readonly {
    /** Where the probe is linted, so the scope under `src/` selects. */
    filePath: string;
    /** The import as written, including the bare directory. */
    specifier: string;
    /** The message the scope is expected to produce. */
    message: RegExp;
  }[] = [
    // core/domain may import only zod and shared/utils.
    ...[
      "../word",
      "../ai",
      "../taskpane",
      "../commands",
      "../analysis",
      "../reformat",
      "../changes",
      "../style",
      "../rules",
      "../formatting",
      "../shared/office",
      "../core/state",
    ].map((specifier) => ({
      filePath: "src/core/domain/probe.ts",
      specifier,
      message: /core\/domain must stay Office-free/,
    })),
    // rules/ and formatting/ are the two deterministic engines.
    ...[
      "../ai",
      "../word",
      "../taskpane",
      "../commands",
      "../analysis",
      "../reformat",
      "../changes",
      "../style",
      "../shared/office",
      "../core/state",
    ].flatMap((specifier) => [
      { filePath: "src/rules/probe.ts", specifier, message: /rules\/ must stay deterministic/ },
      {
        filePath: "src/formatting/probe.ts",
        specifier,
        message: /formatting\/ must stay deterministic/,
      },
    ]),
    // The deterministic style files may not reach AI or another layer.
    ...[
      "../ai",
      "../word",
      "../analysis",
      "../reformat",
      "../changes",
      "../shared/office",
      "../core/state",
    ].map((specifier) => ({
      filePath: "src/style/probe.ts",
      specifier,
      message: /style\/ must stay deterministic/,
    })),
    // changes/ is pure: no analysis, no rules, no UI, no Word.
    ...[
      "../analysis",
      "../rules",
      "../formatting",
      "../style",
      "../ai",
      "../word",
      "../taskpane",
      "../commands",
      "../reformat",
      "../shared/office",
      "../core/state",
    ].map((specifier) => ({
      filePath: "src/changes/probe.ts",
      specifier,
      message: /changes\/ must stay pure/,
    })),
    // The deterministic engine, including the orchestrator and the planner.
    ...[
      "../../ai",
      "../../word",
      "../../taskpane",
      "../../commands",
      "../../reformat",
      "../../changes",
      "../../shared/office",
      "../../core/state",
    ].map((specifier) => ({
      filePath: "src/analysis/deterministic/probe.ts",
      specifier,
      message: /must stay deterministic/,
    })),
    // The sanctioned non-deterministic engines (ADR-0096).
    ...[
      "../../word",
      "../../taskpane",
      "../../commands",
      "../../reformat",
      "../../changes",
      "../../shared/office",
      "../../core/state",
    ].flatMap((specifier) => [
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier,
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier,
        message: /analysis\/semantic\/ must not reach/,
      },
    ]),
    // The preservation validator, which has to be usable with no provider at all.
    // Probed at a real filename rather than at `probe.ts`: the scope names the
    // three files individually and deliberately does not cover the directory,
    // because P4 puts a non-deterministic engine in the same directory and a
    // directory-wide scope would make that engine unpurgable.
    ...[
      "../../ai",
      "../../word",
      "../../taskpane",
      "../../commands",
      "../../reformat",
      "../../changes",
      "../../core/state",
    ].map((specifier) => ({
      filePath: "src/analysis/semantic/preservationValidator.ts",
      specifier,
      message: /must stay local and offline/,
    })),
    // word/ must not reach the consistency or semantic engines at all.
    ...[
      "../analysis/consistency",
      "../analysis/semantic",
      "../ai",
      "../taskpane",
      "../commands",
    ].flatMap((specifier) => [
      {
        filePath: "src/word/probe.ts",
        specifier,
        message: /word\/.*must not/,
      },
    ]),
    // analysis/ may not reach the UI or the word barrel/mutation adapter.
    ...["../taskpane", "../commands", "../word", "../word/index", "../core/state"].map(
      (specifier) => ({
        filePath: "src/analysis/probe.ts",
        specifier,
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      }),
    ),
    // reformat/ may not reach the UI.
    ...["../taskpane", "../commands"].map((specifier) => ({
      filePath: "src/reformat/probe.ts",
      specifier,
      message: /reformat\/ must not import ui or commands/,
    })),
    // ai/ may not reach word, UI, or another engine layer.
    ...[
      "../word",
      "../taskpane",
      "../commands",
      "../analysis",
      "../reformat",
      "../changes",
      "../shared/office",
      "../core/state",
    ].map((specifier) => ({
      filePath: "src/ai/probe.ts",
      specifier,
      message: /ai\/ must not depend on word or ui/,
    })),
    // The troubleshooting registry is pure: no store, engine, UI, or React.
    ...[
      "../../word",
      "../../analysis",
      "../../ai",
      "../../core/state",
      "../../core/config",
      "../../shared/office",
      "../../taskpane",
      "../semantic/gates",
      "../usePageNavigation",
      "react",
    ].map((specifier) => ({
      filePath: "src/taskpane/troubleshooting/probe.ts",
      specifier,
      message: /taskpane\/troubleshooting must stay pure/,
    })),
    // ui/ may not reach the word barrel, even by directory import.
    ...["../word"].flatMap((specifier) => [
      {
        filePath: "src/taskpane/probe.ts",
        specifier,
        message: /must not import revisionAdapter directly/,
      },
      {
        filePath: "src/commands/probe.ts",
        specifier,
        message: /must not import revisionAdapter directly/,
      },
    ]),
  ];

  it.each(BARE_DIRECTORY_CASES)(
    "refuses a bare directory import at $filePath: $specifier",
    async ({ filePath, specifier, message }) => {
      const messages = await boundaryViolations(
        filePath,
        `import { x } from "${specifier}";\nexport const y = x;\n`,
      );
      expect(messages.join(" ")).toMatch(message);
    },
  );

  it("refuses trailing-slash bare word imports in analysis and UI scopes", async () => {
    for (const { filePath, message } of [
      {
        filePath: "src/analysis/probe.ts",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
      {
        filePath: "src/taskpane/probe.ts",
        message: /must not import revisionAdapter directly/,
      },
      {
        filePath: "src/commands/probe.ts",
        message: /must not import revisionAdapter directly/,
      },
    ]) {
      const messages = await boundaryViolations(
        filePath,
        'import { x } from "../word/";\nexport const y = x;\n',
      );
      expect(messages.join(" ")).toMatch(message);
    }
  });

  it("refuses the Office-bearing core/state module from every non-UI scope", async () => {
    const cases = [
      {
        filePath: "src/rules/probe.ts",
        specifier: "../core/state/persistence",
        message: /rules\/ must stay deterministic/,
      },
      {
        filePath: "src/formatting/probe.ts",
        specifier: "../core/state/persistence",
        message: /formatting\/ must stay deterministic/,
      },
      {
        filePath: "src/style/probe.ts",
        specifier: "../core/state/persistence",
        message: /style\/ must stay deterministic/,
      },
      {
        filePath: "src/style/profiler.ts",
        specifier: "../core/state/persistence",
        message: /semantic profiler may reach/,
      },
      {
        filePath: "src/style/learnStyle.ts",
        specifier: "../core/state/persistence",
        message: /learnStyle may import/,
      },
      {
        filePath: "src/changes/probe.ts",
        specifier: "../core/state/persistence",
        message: /changes\/ must stay pure/,
      },
      {
        filePath: "src/analysis/probe.ts",
        specifier: "../core/state/persistence",
        message: /analysis\/ must not import ui or word\/revisionAdapter/,
      },
      {
        filePath: "src/analysis/coverage.ts",
        specifier: "../core/state/persistence",
        message: /coverage must stay pure/,
      },
      {
        filePath: "src/analysis/deterministic/probe.ts",
        specifier: "../../core/state/persistence",
        message: /must stay deterministic/,
      },
      {
        filePath: "src/analysis/consistency/probe.ts",
        specifier: "../../core/state/persistence",
        message: /analysis\/consistency\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/probe.ts",
        specifier: "../../core/state/persistence",
        message: /analysis\/semantic\/ must not reach/,
      },
      {
        filePath: "src/analysis/semantic/preservationValidator.ts",
        specifier: "../../core/state/persistence",
        message: /must stay local and offline/,
      },
      {
        filePath: "src/ai/probe.ts",
        specifier: "../core/state/persistence",
        message: /ai\/ must not depend on word or ui/,
      },
    ];
    for (const { filePath, specifier, message } of cases) {
      const messages = await boundaryViolations(
        filePath,
        `import { loadState } from "${specifier}";\nexport const x = loadState;\n`,
      );
      expect(messages.join(" ")).toMatch(message);
    }
  });

  it("refuses ai/gateway from the ADR-0158 style exceptions", async () => {
    for (const filePath of ["src/style/profiler.ts", "src/style/learnStyle.ts"]) {
      const messages = await boundaryViolations(
        filePath,
        'import { gatewayClient } from "../ai/gateway/gatewayClient";\nexport const x = gatewayClient;\n',
      );
      expect(messages.length).toBeGreaterThan(0);
    }
  });

  it("permits the imports each boundary is supposed to allow", async () => {
    expect(
      await boundaryViolations(
        "src/rules/probe.ts",
        'import { FindingSchema } from "../core/domain/Finding";\nexport const x = FindingSchema;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/analysis/deterministic/probe.ts",
        'import { findTypographyIssues } from "../../rules/typography";\nexport const x = findTypographyIssues;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/taskpane/troubleshooting/probe.ts",
        'import type { CoverageReport } from "../../core/domain/DocumentSnapshot";\nimport { MAX_REVIEW_SELECTION_CHARS } from "../../shared/semanticReview";\nexport type X = [CoverageReport, typeof MAX_REVIEW_SELECTION_CHARS];\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/style/profiler.ts",
        'import { createLlmRegistry } from "../ai/providers/registry";\nexport const x = createLlmRegistry;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/analysis/probe.ts",
        'import { getDocumentSnapshot } from "../word/documentReader";\nexport const x = getDocumentSnapshot;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/taskpane/probe.ts",
        'import { probeWordCapabilities } from "../word/capabilityProbe";\nexport const x = probeWordCapabilities;\n',
      ),
    ).toEqual([]);
    expect(
      await boundaryViolations(
        "src/taskpane/probe.ts",
        'import { getDocumentSnapshot } from "../word/documentReader";\nexport const x = getDocumentSnapshot;\n',
      ),
    ).toEqual([]);
  });

  it("refuses the Office global in deterministic scopes", async () => {
    for (const filePath of [
      "src/core/domain/probe.ts",
      "src/rules/probe.ts",
      "src/formatting/probe.ts",
      "src/style/probe.ts",
      "src/changes/probe.ts",
      "src/analysis/deterministic/probe.ts",
    ]) {
      const messages = await lintMessages(filePath, "export const x = Office.context;\n");
      expect(
        messages.some(
          (message) =>
            message.ruleId === "no-restricted-globals" && /Office\.js/.test(message.message),
        ),
      ).toBe(true);
    }
  });

  it("refuses the Office global in the general analysis scope", async () => {
    const messages = await lintMessages(
      "src/analysis/analysisContext.ts",
      "export const x = Office.context;\n",
    );
    expect(
      messages.some(
        (message) =>
          message.ruleId === "no-restricted-globals" && /Office\.js/.test(message.message),
      ),
    ).toBe(true);
  });

  it("enforces the ForStatement ban inside the taskpane override block", async () => {
    const messages = await lintMessages(
      "src/taskpane/probe.ts",
      "export function probe(): number {\n  let total = 0;\n  for (let i = 0; i < 2; i += 1) total += i;\n  return total;\n}\n",
    );
    expect(
      messages.some(
        (message) =>
          message.ruleId === "no-restricted-syntax" &&
          /array methods or forEach/.test(message.message),
      ),
    ).toBe(true);
  });
});
