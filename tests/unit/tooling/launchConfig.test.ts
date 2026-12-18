/**
 * Guards the VS Code web sideload query string against silent protocol drift.
 *
 * ADR-0054 records the consequence: `.vscode/launch.json` duplicates the
 * sideload query parameters that `office-addin-dev-settings` generates, because
 * `office-addin-debugging` offers no browser selection or remote-debugging port
 * for the web app type. If Microsoft changes the protocol, this configuration
 * would silently stop registering the add-in. This test compares the
 * substituted launch URL with the URL produced by the installed
 * `generateSideloadUrl`.
 */

import { readFileSync } from "node:fs";
import { generateSideloadUrl } from "office-addin-dev-settings";
import { OfficeAddinManifest } from "office-addin-manifest";
import type { ManifestInfo } from "office-addin-manifest";
import { describe, expect, it } from "vitest";

interface LaunchConfiguration {
  name: string;
  type?: string;
  request?: string;
  url?: string;
  port?: number;
  timeout?: number;
  useWebView?: boolean;
  webRoot?: string;
  preLaunchTask?: string;
}

interface LaunchFile {
  variables?: Record<string, string>;
  configurations: LaunchConfiguration[];
}

interface TaskDefinition {
  label: string;
  args?: string[];
}

interface TasksFile {
  tasks: TaskDefinition[];
}

const DOCUMENT_URL = "https://contoso.sharepoint.com/sites/docs/Document.docx?web=1";
const UNIFIED_MANIFEST_LAUNCH = "Word Desktop (Edge Chromium, Unified Manifest)";
const UNIFIED_MANIFEST_TASK = "Debug: Word Desktop (Unified Manifest)";

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(relativePath, "utf8")) as T;
}

function resolveVariable(
  name: string,
  variables: Record<string, string>,
  seen: Set<string>,
): string {
  const value = variables[name];
  if (value === undefined) return `\${${name}}`;
  if (seen.has(name)) throw new Error(`Circular launch variable: ${name}`);
  const next = new Set(seen).add(name);
  return value.replace(/\$\{([^}]+)\}/g, (match, key: string) =>
    key in variables ? resolveVariable(key, variables, next) : match,
  );
}

function resolveUrl(url: string, variables: Record<string, string>): string {
  return url.replace(/\$\{([^}]+)\}/g, (match, key: string) => {
    if (key === "input:officeDocumentUrl") return DOCUMENT_URL;
    return key in variables ? resolveVariable(key, variables, new Set()) : match;
  });
}

function sortedQueryParams(url: string): Array<[string, string]> {
  return Array.from(new URL(url).searchParams.entries()).sort(([left], [right]) =>
    left.localeCompare(right),
  );
}

describe("VS Code launch configuration sideload query", () => {
  const launch = readJson<LaunchFile>(".vscode/launch.json");
  const variables = launch.variables ?? {};

  const webConfigurations = launch.configurations.filter((config) => config.url !== undefined);

  it("compares every web launch configuration with generateSideloadUrl", async () => {
    expect(webConfigurations.map((config) => config.name).sort()).toEqual([
      "Word on the Web (Chrome)",
      "Word on the Web (Edge)",
    ]);

    const manifestInfo: ManifestInfo = await OfficeAddinManifest.readManifestFile("manifest.xml");
    const manifestId = manifestInfo.id;
    const sourceLocation = manifestInfo.defaultSettings?.sourceLocation;
    if (manifestId === undefined || sourceLocation === undefined) {
      throw new Error("manifest.xml must declare an Id and defaultSettings.sourceLocation");
    }
    expect(variables.manifestGuid).toBe(manifestId);
    expect(new URL(sourceLocation).port).toBe(variables.devServerPort);

    const expectedUrl = await generateSideloadUrl("manifest.xml", manifestInfo, DOCUMENT_URL, true);

    await Promise.all(
      webConfigurations.map(async (config) => {
        const actualUrl = resolveUrl(config.url ?? "", variables);
        expect(actualUrl, config.name).toBe(expectedUrl);
        expect(sortedQueryParams(actualUrl), config.name).toEqual(sortedQueryParams(expectedUrl));

        const params = new URL(actualUrl).searchParams;
        expect(params.get("wdaddindevserverport"), config.name).toBe("3000");
        expect(params.get("wdaddinmanifestfile"), config.name).toBe("manifest.xml");
        expect(params.get("wdaddinmanifestguid"), config.name).toBe(manifestId);
        expect(params.get("wdaddintest"), config.name).toBe("true");
      }),
    );
  });

  it("keeps the unified-manifest desktop configuration wired to its task", () => {
    const configuration = launch.configurations.find(
      (config) => config.name === UNIFIED_MANIFEST_LAUNCH,
    );
    expect(configuration).toMatchObject({
      type: "msedge",
      request: "attach",
      useWebView: true,
      port: 9229,
      timeout: 600000,
      webRoot: "${workspaceFolder}",
      preLaunchTask: UNIFIED_MANIFEST_TASK,
    });
    expect(configuration?.url).toBeUndefined();

    const tasks = readJson<TasksFile>(".vscode/tasks.json");
    const task = tasks.tasks.find((entry) => entry.label === UNIFIED_MANIFEST_TASK);
    expect(task?.args).toEqual(["run", "start:desktop:json", "--", "--app", "Word"]);
  });
});
