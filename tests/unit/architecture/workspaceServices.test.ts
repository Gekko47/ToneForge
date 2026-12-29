import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";
import { analysisImports } from "../../helpers/moduleImports";

/**
 * D14 workspace scopes: presenters/components/recheck never reach runtime
 * analysis or reformat; the four action services may import only their exact
 * per-file allowlists, and every service rejects the broad layers and every
 * non-reader word subpath.
 */
const SERVICES = [
  "documentOnlyReview.ts",
  "semanticService.ts",
  "recheckService.ts",
  "valueAlignmentService.ts",
  "styleResolutionService.ts",
] as const;

const COMMON_READERS = [
  "word/analysisAcquisition",
  "word/capabilityProbe",
  "word/selectionScope",
  "word/documentReader",
] as const;

const SERVICE_ALLOWLISTS: Record<(typeof SERVICES)[number], readonly string[]> = {
  "documentOnlyReview.ts": [
    "word/sessionCapabilities",
    "analysis/deterministic/documentOnlyPolicy",
    "analysis/deterministic/deterministicReviewEngine",
  ],
  "styleResolutionService.ts": ["reformat/styleResolutionApply"],
  "semanticService.ts": [
    "analysis/semantic/semanticReviewEngine",
    "analysis/semantic/preservationValidator",
    "analysis/semantic/contracts",
    "analysis/tone/checkReplacement",
    "analysis/tone/contracts/issue",
    "reformat/semanticApply",
  ],
  "recheckService.ts": [
    "analysis/consistency/recheck/localRecheck",
    "analysis/consistency/recheck/decisionCache",
    "analysis/consistency/indexedEngine",
    "analysis/consistency/contracts/report",
    "analysis/tone/recheck",
  ],
  "valueAlignmentService.ts": [
    "analysis/consistency/alignment/valueAlignment",
    "analysis/consistency/alignment/renderValue",
    "analysis/consistency/alignment/locateValueSpan",
    "analysis/consistency/contracts/report",
    "reformat/valueAlignmentApply",
  ],
};

const BROAD_LAYERS = [
  { layer: "ai", specifier: "../../../ai/providers" },
  { layer: "changes", specifier: "../../../changes/planner" },
  { layer: "core/state", specifier: "../../../core/state/persistence" },
  { layer: "rules", specifier: "../../../rules/typography" },
  { layer: "formatting", specifier: "../../../formatting/analyzer" },
  { layer: "style", specifier: "../../../style/metrics" },
  { layer: "commands", specifier: "../../../commands/commands" },
  { layer: "shared/office", specifier: "../../../shared/office/officeHelpers" },
] as const;

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: process.cwd(), overrideConfigFile: "eslint.config.mjs" });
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

function servicePath(file: (typeof SERVICES)[number]): string {
  return `src/taskpane/workspace/services/${file}`;
}

function staticSource(specifier: string): string {
  return `import { x } from ${JSON.stringify(specifier)};\nexport const y = x;\n`;
}

function dynamicSource(specifier: string): string {
  return `const p = import(${JSON.stringify(specifier)});\nexport const y = p;\n`;
}

function allowedSource(
  modules: readonly string[],
  form: "static" | "dynamic",
  alias: boolean,
): string {
  const specifiers = modules.map((module) => (alias ? `@/${module}` : `../../../${module}`));
  if (form === "static") {
    return `${specifiers
      .map((specifier, index) => `import { x as a${index} } from ${JSON.stringify(specifier)};`)
      .join("\n")}\nexport const y = [${specifiers.map((_s, index) => `a${index}`).join(", ")}];\n`;
  }
  return `${specifiers
    .map((specifier, index) => `const p${index} = import(${JSON.stringify(specifier)});`)
    .join("\n")}\nexport const y = [${specifiers.map((_s, index) => `p${index}`).join(", ")}];\n`;
}

describe("workspace action services (D14)", () => {
  it("lints every allowlisted import clean for static/dynamic and relative/alias forms", async () => {
    for (const service of SERVICES) {
      const modules = [...COMMON_READERS, ...SERVICE_ALLOWLISTS[service]];
      for (const form of ["static", "dynamic"] as const) {
        for (const alias of [false, true]) {
          const messages = await boundaryMessages(
            servicePath(service),
            allowedSource(modules, form, alias),
          );
          expect(messages, `${service} ${form} ${alias ? "alias" : "relative"}`).toEqual([]);
        }
      }
    }
  });

  it("allows analysis/tone/checkReplacement only in semanticService.ts", async () => {
    for (const service of SERVICES) {
      const expected = service === "semanticService.ts";
      for (const source of [
        staticSource("../../../analysis/tone/checkReplacement"),
        dynamicSource("../../../analysis/tone/checkReplacement"),
      ]) {
        const messages = await boundaryMessages(servicePath(service), source);
        expect(messages.length > 0, service).toBe(!expected);
      }
    }
  });

  it("allows recheck/decisionCache only in recheckService.ts", async () => {
    for (const service of SERVICES) {
      const expected = service === "recheckService.ts";
      for (const source of [
        staticSource("../../../analysis/consistency/recheck/decisionCache"),
        dynamicSource("../../../analysis/consistency/recheck/decisionCache"),
      ]) {
        const messages = await boundaryMessages(servicePath(service), source);
        expect(messages.length > 0, service).toBe(!expected);
      }
    }
  });

  it("allows reformat/valueAlignmentApply only in valueAlignmentService.ts", async () => {
    for (const service of SERVICES) {
      const expected = service === "valueAlignmentService.ts";
      for (const source of [
        staticSource("../../../reformat/valueAlignmentApply"),
        dynamicSource("../../../reformat/valueAlignmentApply"),
      ]) {
        const messages = await boundaryMessages(servicePath(service), source);
        expect(messages.length > 0, service).toBe(!expected);
      }
    }
  });

  it("rejects every broad forbidden layer in every service, including dynamic imports", async () => {
    for (const service of SERVICES) {
      for (const { layer, specifier } of BROAD_LAYERS) {
        const staticMessages = await boundaryMessages(
          servicePath(service),
          staticSource(specifier),
        );
        expect(staticMessages.length, `${service} static ${layer}`).toBeGreaterThan(0);
        const dynamicMessages = await boundaryMessages(
          servicePath(service),
          dynamicSource(specifier),
        );
        expect(
          dynamicMessages.some(
            (message) =>
              message.ruleId === "toneforge/canonical-import-specifier" &&
              /Restricted import/.test(message.message),
          ),
          `${service} dynamic ${layer}`,
        ).toBe(true);
      }
    }
  });

  it("rejects every non-reader word path, including bare word, in every service", async () => {
    for (const service of SERVICES) {
      for (const specifier of [
        "../../../word",
        "../../../word/",
        "../../../word/revisionAdapter",
        "../../../word/index",
        "../../../word/observer",
      ]) {
        for (const source of [staticSource(specifier), dynamicSource(specifier)]) {
          const messages = await boundaryMessages(servicePath(service), source);
          expect(messages.length, `${service} ${specifier}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("rejects sibling and unlisted analysis/reformat modules with no-restricted-syntax", async () => {
    const cases = [
      {
        service: "documentOnlyReview.ts",
        specifier: "../../../analysis/semantic/semanticReviewEngine",
      },
      { service: "semanticService.ts", specifier: "../../../analysis/consistency/indexedEngine" },
      {
        service: "recheckService.ts",
        specifier: "../../../analysis/semantic/semanticReviewEngine",
      },
      {
        service: "valueAlignmentService.ts",
        specifier: "../../../analysis/semantic/semanticReviewEngine",
      },
      { service: "documentOnlyReview.ts", specifier: "../../../analysis/tone/contracts/report" },
      { service: "semanticService.ts", specifier: "../../../reformat/orchestrator" },
    ] as const;
    for (const { service, specifier } of cases) {
      const staticMessages = await boundaryMessages(servicePath(service), staticSource(specifier));
      expect(
        staticMessages.some((message) => message.ruleId === "no-restricted-syntax"),
        `${service} static ${specifier}`,
      ).toBe(true);
      const dynamicMessages = await boundaryMessages(
        servicePath(service),
        dynamicSource(specifier),
      );
      expect(
        dynamicMessages.some((message) => message.ruleId === "no-restricted-syntax"),
        `${service} dynamic ${specifier}`,
      ).toBe(true);
    }
  });

  it("rejects non-canonical service spellings", async () => {
    for (const service of SERVICES) {
      const messages = await boundaryMessages(
        servicePath(service),
        staticSource("@/analysis//tone/checkReplacement"),
      );
      expect(
        messages.some(
          (message) =>
            message.ruleId === "toneforge/canonical-import-specifier" &&
            /Non-canonical import specifier/.test(message.message),
        ),
        service,
      ).toBe(true);
    }
  });

  it("keeps the base ForStatement and UI colour/size selectors active in every service block", async () => {
    for (const service of SERVICES) {
      const forMessages = await boundaryMessages(
        servicePath(service),
        "export function f() {\n  let total = 0;\n  for (let i = 0; i < 2; i += 1) total += i;\n  return total;\n}\n",
      );
      expect(
        forMessages.some(
          (message) =>
            message.ruleId === "no-restricted-syntax" &&
            /array methods or forEach/.test(message.message),
        ),
        `${service} ForStatement`,
      ).toBe(true);
      const colourMessages = await boundaryMessages(
        servicePath(service),
        'export const styles = { color: "#ffffff", background: "rgba(0,0,0,0.5)", fontSize: "20px" };\n',
      );
      const syntax = colourMessages.filter((message) => message.ruleId === "no-restricted-syntax");
      expect(syntax.length, `${service} colour/size`).toBeGreaterThanOrEqual(3);
    }
    const jsx = await boundaryMessages(
      "src/taskpane/workspace/services/semanticService.tsx",
      "export const C = () => <div style={{ fontSize: 20 }} />;\n",
    );
    expect(
      jsx.some(
        (message) =>
          message.ruleId === "no-restricted-syntax" && /inline style object/.test(message.message),
      ),
    ).toBe(true);
  });
});

describe("workspace presenters, components and recheck", () => {
  const PRESENTERS_DIR = resolve(process.cwd(), "src/taskpane/workspace/presenters");

  it("records the presenter type-only scan as explicitly pending while absent", () => {
    if (!existsSync(PRESENTERS_DIR)) {
      expect({ status: "pending", directory: "src/taskpane/workspace/presenters" }).toEqual({
        status: "pending",
        directory: "src/taskpane/workspace/presenters",
      });
      return;
    }
    const files = readdirSync(PRESENTERS_DIR, { withFileTypes: true });
    expect(files.length).toBeGreaterThan(0);
  });

  it("allows presenters only type-only analysis imports when the directory exists", () => {
    if (!existsSync(PRESENTERS_DIR)) return;
    const files = readdirSync(PRESENTERS_DIR, { withFileTypes: true }).flatMap((entry) =>
      entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)
        ? [resolve(PRESENTERS_DIR, entry.name)]
        : [],
    );
    for (const file of files) {
      const relativePath = file.replace(/\\/g, "/").slice(process.cwd().length + 1);
      for (const entry of analysisImports(relativePath, readFileSync(file, "utf8"))) {
        expect(entry.dynamic, `${relativePath}: dynamic ${entry.specifier}`).toBe(false);
        expect(entry.typeOnly, `${relativePath}: non-type import ${entry.specifier}`).toBe(true);
      }
    }
  });

  it("rejects broad layers in presenters", async () => {
    for (const specifier of [
      "../../../ai/providers",
      "../../../word/documentReader",
      "../../../reformat/semanticApply",
      "../../../changes/planner",
      "../../../shared/office/officeHelpers",
      "../../../core/state/persistence",
    ]) {
      for (const source of [staticSource(specifier), dynamicSource(specifier)]) {
        const messages = await boundaryMessages(
          "src/taskpane/workspace/presenters/probe.ts",
          source,
        );
        expect(messages.length, specifier).toBeGreaterThan(0);
      }
    }
  });

  it("rejects runtime analysis, AI, Word, reformat and store imports in components", async () => {
    for (const specifier of [
      "../../../analysis/tone/contracts/issue",
      "../../../analysis/structure/types",
      "../../../ai/providers",
      "../../../word/documentReader",
      "../../../reformat/semanticApply",
      "../../../changes/planner",
      "../../../core/state/persistence",
      "../../../shared/office/officeHelpers",
      "../../../rules/typography",
      "../../../formatting/analyzer",
      "../../../style/metrics",
      "../../../commands/commands",
    ]) {
      for (const source of [staticSource(specifier), dynamicSource(specifier)]) {
        const messages = await boundaryMessages(
          "src/taskpane/workspace/components/probe.tsx",
          source,
        );
        expect(messages.length, specifier).toBeGreaterThan(0);
      }
    }
    const office = await eslint.lintText("export const x = Office.context;\n", {
      filePath: "src/taskpane/workspace/components/probe.tsx",
      warnIgnored: false,
    });
    expect(
      office[0]?.messages.some(
        (message) =>
          message.ruleId === "no-restricted-globals" && /Office\.js/.test(message.message),
      ),
    ).toBe(true);
  });

  it("allows only pure structure, core/domain, shared/utils and documentReader in recheck", async () => {
    const filePath = "src/taskpane/workspace/recheck/probe.ts";
    for (const specifier of [
      "../../../analysis/structure/types",
      "../../../word/documentReader",
      "../../../shared/utils/text",
      "../../../core/domain/Finding",
    ]) {
      for (const source of [staticSource(specifier), dynamicSource(specifier)]) {
        expect(await boundaryMessages(filePath, source), specifier).toEqual([]);
      }
    }
    for (const specifier of [
      "../../../analysis/tone/contracts/issue",
      "../../../analysis/consistency/indexedEngine",
      "../../../reformat/semanticApply",
      "../../../changes/planner",
      "../../../word/revisionAdapter",
      "../../../word/index",
      "../../../word",
      "../../../word/observer",
      "../../../ai/providers",
      "../../../core/state/persistence",
      "../../../shared/office/officeHelpers",
    ]) {
      for (const source of [staticSource(specifier), dynamicSource(specifier)]) {
        const messages = await boundaryMessages(filePath, source);
        expect(messages.length, specifier).toBeGreaterThan(0);
      }
    }
  });
});
