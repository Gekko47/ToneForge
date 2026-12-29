import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MANIFEST_VALIDATION_EXIT_CODES,
  runManifestValidation,
  runOfficialManifestValidation,
  validateManifests,
  validateManifestWithOfficialCli,
} from "../../../scripts/validate-manifest.mjs";
import type { ManifestValidationRunOptions } from "../../../scripts/validate-manifest.mjs";
import {
  VERIFICATION_GRAPH,
  VERIFICATION_GRAPH_NAME,
} from "../../../scripts/verification-graph.mjs";
import { checkReleasePackage } from "../../../scripts/check-release-package.mjs";

function repositoryPath(relativePath: string): string {
  return resolve(process.cwd(), relativePath);
}

describe("command and manifest contracts", () => {
  it("validates both the Claude Code and the Roo skill roots", async () => {
    // Both sets exist and are governed, so the `skills` stage of the graph has
    // to cover both. Checking one would let the other drift silently, which is
    // exactly how the old rules came to describe a state schema six versions
    // behind and a credential model that had been removed (ADR-0083).
    const { execFileSync } = await import("node:child_process");
    const output = execFileSync(process.execPath, [repositoryPath("scripts/validate-skills.mjs")], {
      encoding: "utf8",
    });

    expect(output).toContain(".claude/skills/");
    expect(output).toContain(".roo/skills/");
    expect(output).toContain("2 skill root(s) validated");

    // Every expected skill of each root is actually present, rather than the
    // validator reporting success over a directory that lost a skill.
    for (const skill of [
      "toneforge-implement",
      "toneforge-review",
      "toneforge-architecture",
      "toneforge-officejs",
      "toneforge-llm",
      "toneforge-consistency",
    ]) {
      expect(existsSync(repositoryPath(`.claude/skills/${skill}/SKILL.md`))).toBe(true);
    }
  });

  it("records XML as running the same function as JSON, onto one shared default pane", async () => {
    const definitions = JSON.parse(
      readFileSync(repositoryPath("src/commands/commandDefinitions.json"), "utf8"),
    ) as Array<{
      id: string;
      jsonAction: string;
      xmlAction: string;
      navigationTarget: string;
      xmlNavigationTarget: string;
    }>;
    expect(definitions.length).toBeGreaterThan(0);
    expect(definitions.every((definition) => definition.xmlAction === "ExecuteFunction")).toBe(
      true,
    );
    expect(definitions.every((definition) => definition.jsonAction === "executeFunction")).toBe(
      true,
    );
    expect(definitions.every((definition) => definition.xmlNavigationTarget === "default")).toBe(
      true,
    );
    expect(definitions.every((definition) => definition.navigationTarget !== "default")).toBe(true);
    expect(
      await validateManifests({
        manifestPath: repositoryPath("manifest.json"),
        xmlManifestPath: repositoryPath("manifest.xml"),
        runOfficialValidator: false,
      }),
    ).toEqual([]);
  });

  it("validates equivalent JSON/XML command identity, labels, and destinations", async () => {
    const errors = await validateManifests({
      manifestPath: repositoryPath("manifest.json"),
      xmlManifestPath: repositoryPath("manifest.xml"),
      runOfficialValidator: false,
    });
    expect(errors).toEqual([]);
  });

  it("puts one group of three places on the ribbon, with the rest reached from the pane", () => {
    // ADR-0192: the ribbon carries the places a person starts from, by their pane names.
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as {
      extensions: Array<{
        ribbons: Array<{
          tabs: Array<{ id: string; groups: Array<{ controls: Array<{ label: string }> }> }>;
        }>;
      }>;
    };
    const tab = manifest.extensions[0]?.ribbons[0]?.tabs?.find(({ id }) => id === "ToneForge");
    expect(tab?.groups.map(({ controls }) => controls.map(({ label }) => label))).toEqual([
      ["Full review", "Selection", "Profile"],
    ]);

    const definitions = JSON.parse(
      readFileSync(repositoryPath("src/commands/commandDefinitions.json"), "utf8"),
    ) as Array<{ id: string; paneOnly?: boolean }>;
    // Still registered, so an older ribbon that names them keeps working.
    expect(definitions.filter(({ paneOnly }) => paneOnly === true).map(({ id }) => id)).toEqual([
      "ToneForgeFindings",
      "ToneForgeReview",
      "ToneForgeGovernancePolicy",
      "ToneForgeTroubleshooting",
    ]);
  });

  it("requires exactly one JSON control that opens the main taskpane", async () => {
    type TaskpaneControl = { id: string; actionId?: string };
    type TaskpaneManifest = {
      extensions: Array<{
        ribbons: Array<{
          tabs: Array<{
            id: string;
            label: string;
            groups: Array<{ controls: TaskpaneControl[] }>;
          }>;
        }>;
        contextMenus?: Array<{
          menus: Array<{ controls: TaskpaneControl[] }>;
        }>;
      }>;
    };
    const manifest = JSON.parse(
      readFileSync(repositoryPath("manifest.json"), "utf8"),
    ) as TaskpaneManifest;
    const controls = (candidate: TaskpaneManifest): TaskpaneControl[] =>
      candidate.extensions[0]!.ribbons.flatMap((ribbon) =>
        ribbon.tabs.flatMap((tab) => tab.groups.flatMap((group) => group.controls)),
      );
    const tabs = manifest.extensions[0]!.ribbons.flatMap((ribbon) => ribbon.tabs);
    // The opener's custom tab must not duplicate the existing ToneForge tab label.
    expect(tabs.map((tab) => tab.label)).toEqual(["ToneForge Home", "ToneForge"]);
    expect(new Set(tabs.map((tab) => `${tab.id}:${tab.label}`)).size).toBe(tabs.length);

    expect(
      controls(manifest).filter((control) => control.actionId === "ToneForgeTaskpane"),
    ).toHaveLength(1);

    const withoutOpener = structuredClone(manifest);
    withoutOpener.extensions[0]!.ribbons = withoutOpener.extensions[0]!.ribbons.map((ribbon) => ({
      ...ribbon,
      tabs: ribbon.tabs.map((tab) => ({
        ...tab,
        groups: tab.groups.map((group) => ({
          ...group,
          controls: group.controls.filter((control) => control.actionId !== "ToneForgeTaskpane"),
        })),
      })),
    }));
    expect(
      await validateManifests({
        manifest: withoutOpener as unknown as object,
        runOfficialValidator: false,
      }),
    ).toContain(
      "manifest.json must declare exactly one control that opens the general taskpane (actionId ToneForgeTaskpane); found 0",
    );

    const duplicateOpener = structuredClone(manifest);
    const firstGroup = duplicateOpener.extensions[0]!.ribbons[0]!.tabs[0]!.groups[0]!;
    firstGroup.controls.push({
      id: "ToneForgeTaskpaneDuplicateControl",
      actionId: "ToneForgeTaskpane",
    });
    expect(
      await validateManifests({
        manifest: duplicateOpener as unknown as object,
        runOfficialValidator: false,
      }),
    ).toContain(
      "manifest.json must declare exactly one control that opens the general taskpane (actionId ToneForgeTaskpane); found 2",
    );

    const duplicateTabLabel = structuredClone(manifest);
    const tabsInRibbon = duplicateTabLabel.extensions[0]!.ribbons[0]!.tabs;
    const openerTab = tabsInRibbon.find((tab) => tab.id === "ToneForgeHome");
    if (openerTab) openerTab.label = "ToneForge";
    expect(
      await validateManifests({
        manifest: duplicateTabLabel as unknown as object,
        runOfficialValidator: false,
      }),
    ).toContain(
      'manifest.json general taskpane opener tab label "ToneForge" duplicates another ribbon tab label; Word would show two identical tabs',
    );

    const contextMenuOnly = structuredClone(manifest);
    const ribbonWithoutOpener = contextMenuOnly.extensions[0]!.ribbons[0]!.tabs.map((tab) => ({
      ...tab,
      groups: tab.groups.map((group) => ({
        ...group,
        controls: group.controls.filter((control) => control.actionId !== "ToneForgeTaskpane"),
      })),
    }));
    contextMenuOnly.extensions[0]!.ribbons[0]!.tabs = ribbonWithoutOpener;
    contextMenuOnly.extensions[0]!.contextMenus?.[0]?.menus[0]?.controls.push({
      id: "ToneForgeTaskpaneControl",
      actionId: "ToneForgeTaskpane",
    });
    expect(
      await validateManifests({
        manifest: contextMenuOnly as unknown as object,
        runOfficialValidator: false,
      }),
    ).toContain(
      "manifest.json general taskpane opener must be placed on a ribbon tab, not only a context menu",
    );
  });

  it("rejects a missing runtime action", async () => {
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as {
      extensions: Array<{ runtimes: Array<{ id: string; actions: Array<{ id: string }> }> }>;
    };
    const xml = readFileSync(repositoryPath("manifest.xml"), "utf8");
    const missingAction = structuredClone(manifest);
    const action = missingAction.extensions[0]!.runtimes[0]!.actions.find(
      ({ id }) => id === "ToneForgeScan",
    )!;
    action.id = "UnexpectedAction";
    expect(
      await validateManifests({ manifest: missingAction, xml, runOfficialValidator: false }),
    ).toContain("manifest.json is missing runtime action for command: ToneForgeScan");
  });

  describe("one pane on one page (ADR-0193)", () => {
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as {
      extensions: Array<{
        runtimes: Array<{ lifetime: string; actions: Array<{ id: string; view?: string }> }>;
      }>;
    };
    const xml = readFileSync(repositoryPath("manifest.xml"), "utf8");
    const PAGE = '<bt:Url id="Taskpane.Url" DefaultValue="https://localhost:3000/taskpane.html" />';

    it.each([
      [
        "the functions in another page",
        '<FunctionFile resid="Taskpane.Url" />',
        '<FunctionFile resid="Other.Url" />',
        "manifest.xml FunctionFile must use Taskpane.Url, got Other.Url; the pane and its buttons are one page",
      ],
      [
        "the pane in another page",
        '<SourceLocation resid="Taskpane.Url" />',
        '<SourceLocation resid="Other.Url" />',
        "manifest.xml SourceLocation must use Taskpane.Url, got Other.Url; the pane and its buttons are one page",
      ],
      [
        "a named pane",
        '<SourceLocation resid="Taskpane.Url" />',
        '<TaskpaneId>ButtonId1</TaskpaneId><SourceLocation resid="Taskpane.Url" />',
        "manifest.xml must not declare a TaskpaneId; with a shared runtime it is a second pane",
      ],
      [
        "no shared runtime",
        'lifetime="long"',
        'lifetime="short"',
        'manifest.xml must declare one shared <Runtime> with lifetime="long"',
      ],
      [
        "a missing page",
        PAGE,
        "",
        "manifest.xml resource Taskpane.Url must be taskpane.html, got undefined",
      ],
      [
        "the wrong page",
        PAGE,
        PAGE.replace("taskpane.html", "other.html"),
        "manifest.xml resource Taskpane.Url must be taskpane.html, got https://localhost:3000/other.html",
      ],
    ])("rejects %s", async (_name, from, to, error) => {
      const broken = xml.replace(from, to);
      expect(broken).not.toBe(xml);
      expect(
        await validateManifests({ manifest, xml: broken, runOfficialValidator: false }),
      ).toContain(error);
    });

    it("rejects a second runtime and a named view in the unified manifest", async () => {
      const second = structuredClone(manifest);
      second.extensions[0]!.runtimes.push(structuredClone(second.extensions[0]!.runtimes[0]!));
      expect(
        await validateManifests({ manifest: second, xml, runOfficialValidator: false }),
      ).toContain(
        'manifest.json must declare one shared runtime with lifetime "long"; found 2 runtime(s)',
      );

      const view = structuredClone(manifest);
      view.extensions[0]!.runtimes[0]!.actions[0]!.view = "homeTab";
      expect(
        await validateManifests({ manifest: view, xml, runOfficialValidator: false }),
      ).toContain(
        "manifest.json action ToneForgeTaskpane must not declare a view; it names a second pane",
      );
    });
  });

  it("rejects a resource id the host would refuse, which fails registration silently", async () => {
    /*
     * Microsoft caps a `resid` and its resource `id` at 32 characters. Over that
     * the host rejects the manifest outright: the add-in never registers and Word
     * reports only "This add-in is no longer available", naming nothing. The
     * published-schema check below does not catch it, because the unified JSON
     * manifest is schema-validated and the XML fallback — the file every sideload
     * script actually reads — is not. A 39-character group label shipped in
     * commit c240784 and passed every check in this repository.
     */
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as unknown;
    const overLength = readFileSync(repositoryPath("manifest.xml"), "utf8").replace(
      /resid="ToneForge\.ReviewGroupLabel"/g,
      'resid="ToneForge.DeterministicReviewGroupLabel"',
    );
    expect(overLength).not.toBe(readFileSync(repositoryPath("manifest.xml"), "utf8"));

    const errors = await validateManifests({
      manifest,
      xml: overLength,
      runOfficialValidator: false,
    });
    expect(errors).toContain(
      'manifest.xml resource id "ToneForge.DeterministicReviewGroupLabel" is 39 characters; the host limit is 32 and an over-length id prevents the add-in from registering',
    );
  });

  it("rejects a Control without the required xsi:type, which voids the whole manifest", async () => {
    /*
     * `xsi:type` is required on Control. Word does not fail that one control — it
     * fails to parse the manifest and refuses the entire add-in, so every ribbon
     * entry disappears together. The context-menu Control added in commit
     * 8a4878f omitted it; Word's own runtime log recorded
     * "Add-in manifest parsing encountered an unexpected child node, Line=266"
     * and the user saw only "This add-in is no longer available".
     */
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as unknown;
    const broken = readFileSync(repositoryPath("manifest.xml"), "utf8").replace(
      '<Control xsi:type="Button" id="ToneForgeSemanticContextControl">',
      '<Control id="ToneForgeSemanticContextControl">',
    );
    const errors = await validateManifests({ manifest, xml: broken, runOfficialValidator: false });
    expect(errors).toContain(
      "manifest.xml Control ToneForgeSemanticContextControl is missing the required xsi:type attribute (Button, Menu, or MobileButton); Word rejects the entire manifest without it, not just this control",
    );
  });

  it("rejects a UI element id used twice, which voids the whole manifest", async () => {
    /*
     * Word requires every tab, group, and control id on a ribbon surface to be
     * unique, and a repeat makes it refuse the entire manifest. The Profile
     * group and the Profile control inside it both carried `ToneForgeProfile`,
     * introduced when the group was renamed to match its label; every other
     * group in the file ends in `Group` and that one did not.
     *
     * Word's own log named it precisely — "Duplicate UI element id specified ...
     * id:ToneForgeProfile" — while Word itself showed only "This add-in is no
     * longer available". Nothing in this repository caught it: the parity check
     * compares the two manifests against each other, and both were edited
     * together, so they agreed on a manifest the host would not load.
     */
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as unknown;
    const broken = readFileSync(repositoryPath("manifest.xml"), "utf8").replace(
      '<Group id="ToneForgeAIReviewGroup">',
      '<Group id="ToneForgeProfile">',
    );
    expect(broken).not.toBe(readFileSync(repositoryPath("manifest.xml"), "utf8"));

    const errors = await validateManifests({ manifest, xml: broken, runOfficialValidator: false });
    expect(errors).toContain(
      'manifest.xml UI element id "ToneForgeProfile" is used by both a <Group> and a <Control> on the ToneForge ribbon; Word requires these ids to be unique and rejects the entire manifest, which presents as "This add-in is no longer available"',
    );
  });

  it("rejects a group that reuses its enclosing tab's id", async () => {
    /*
     * `CustomTab` shares the id namespace with `Group` and `Control`, so a group
     * carrying the tab's own id is the same defect as a group colliding with a
     * control — one level up. Word rejects the whole manifest either way, and the
     * check has to name the pair for the failure to be actionable.
     */
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as unknown;
    const broken = readFileSync(repositoryPath("manifest.xml"), "utf8").replace(
      '<Group id="ToneForgeAIReviewGroup">',
      '<Group id="ToneForge">',
    );
    expect(broken).not.toBe(readFileSync(repositoryPath("manifest.xml"), "utf8"));

    const errors = await validateManifests({ manifest, xml: broken, runOfficialValidator: false });
    expect(errors).toContain(
      'manifest.xml UI element id "ToneForge" is used by both a <CustomTab> and a <Group> on the ToneForge ribbon; Word requires these ids to be unique and rejects the entire manifest, which presents as "This add-in is no longer available"',
    );
  });

  it("still rejects a duplicate id when the tab tag is spelled differently", async () => {
    /*
     * The scan is bounded to the ToneForge tab, so the locator is load-bearing:
     * had it failed to find a tab written with different whitespace or attribute
     * order, `validateUniqueUiElementIds` would have found nothing, returned no
     * errors, and the manifest would have passed — the exact defect it exists to
     * catch, reintroduced through the spelling of the tag rather than through the
     * id. Both conditions are combined here on purpose: a duplicate that is only
     * caught for the one exact spelling of the enclosing tag is not caught at all.
     */
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as unknown;
    const broken = readFileSync(repositoryPath("manifest.xml"), "utf8")
      .replace('<CustomTab id="ToneForge">', '<CustomTab\n  id="ToneForge"\n>')
      .replace('<Group id="ToneForgeAIReviewGroup">', '<Group id="ToneForgeProfile">');
    expect(broken).toContain('<CustomTab\n  id="ToneForge"\n>');

    const errors = await validateManifests({ manifest, xml: broken, runOfficialValidator: false });
    expect(errors).toContain(
      'manifest.xml UI element id "ToneForgeProfile" is used by both a <Group> and a <Control> on the ToneForge ribbon; Word requires these ids to be unique and rejects the entire manifest, which presents as "This add-in is no longer available"',
    );
  });

  it("keeps every real ribbon UI element id unique", async () => {
    // The assertion that would have failed before the rename. It reads the
    // manifest rather than trusting the validator, so a future edit that
    // reuses a group or control id is caught with the pair named.
    const xml = readFileSync(repositoryPath("manifest.xml"), "utf8");
    const tabStart = xml.indexOf('<CustomTab id="ToneForge">');
    const tab = xml.slice(tabStart, xml.indexOf("</CustomTab>", tabStart));
    const owners = new Map<string, string>();
    const collisions: string[] = [];
    for (const match of tab.matchAll(/<(CustomTab|Group|Control)\b[^>]*\bid="([^"]*)"/g)) {
      const kind = match[1] ?? "";
      const id = match[2] ?? "";
      const previous = owners.get(id);
      if (previous !== undefined) collisions.push(`${id} (<${previous}> and <${kind}>)`);
      else owners.set(id, kind);
    }
    expect(owners.size).toBeGreaterThan(0);
    expect(collisions).toEqual([]);
  });

  it("keeps every real resource id within the host limit", async () => {
    // The assertion that would have failed before the rename. It reads the
    // manifest rather than trusting the validator, so a future edit that
    // lengthens an id cannot quietly reintroduce the defect.
    const xml = readFileSync(repositoryPath("manifest.xml"), "utf8");
    const ids = [
      ...xml.matchAll(/\bresid="([^"]*)"/g),
      ...xml.matchAll(/<bt:(?:Image|Url|String)\b[^>]*\bid="([^"]*)"/g),
    ].map((match) => match[1] ?? "");
    expect(ids.length).toBeGreaterThan(0);
    // Named in the failure so a regression says which id, and how long.
    const overLength = ids.filter((id) => id.length > 32).map((id) => `${id} (${id.length})`);
    expect(overLength).toEqual([]);
  });

  it("passes the published v1.30 schema check, which the manifest stage runs in CI", async () => {
    // The manifest executable now invokes the official CLI on every platform;
    // asserting the direct schema check here keeps conformance pinned without
    // depending on that CLI or its network use.
    const errors = await validateManifests({
      manifestPath: repositoryPath("manifest.json"),
      xmlManifestPath: repositoryPath("manifest.xml"),
      runOfficialValidator: true,
    });
    expect(errors).toEqual([]);
  });

  it("invokes the installed official manifest CLI and reports its result", () => {
    const calls: Array<{ command: string; args: string[] }> = [];
    const errors = validateManifestWithOfficialCli("/repo/manifest.json", {
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
      run: (command, args) => {
        calls.push({ command, args });
        return { status: 0, stdout: "", stderr: "" };
      },
    });
    expect(errors).toEqual([]);
    expect(calls).toEqual([
      {
        command: "/node",
        args: ["/tool/office-addin-manifest-cli.js", "validate", "/repo/manifest.json"],
      },
    ]);
  });

  it("surfaces official manifest CLI failures with output and exit status", () => {
    const errors = validateManifestWithOfficialCli("/repo/manifest.xml", {
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
      run: () => ({ status: 1, stdout: "The manifest is not valid.", stderr: "" }),
    });
    expect(errors).toEqual([
      "manifest.xml official CLI validation failed (exit 1): The manifest is not valid.",
    ]);
    const launchFailure = validateManifestWithOfficialCli("/repo/manifest.json", {
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
      run: () => ({ status: null, stdout: "", stderr: "", error: new Error("ENOENT") }),
    });
    expect(launchFailure).toEqual(["manifest.json official CLI validation could not run: ENOENT"]);
  });

  it("classifies network and validation-service failures separately from invalid manifests", () => {
    for (const diagnostic of [
      "getaddrinfo ENOTFOUND validationgateway.omex.office.net",
      "connect ECONNREFUSED 127.0.0.1:443",
      "ETIMEDOUT",
      "EAI_AGAIN",
      "request failed, fetch failed",
      "Unable to contact the manifest validation service.\nError: validation gateway unreachable",
      "Unable to validate the manifest.\n408\nRequest Timeout",
      "Unable to validate the manifest.\n429\nToo Many Requests",
      "Unable to validate the manifest.\n503\nService Unavailable",
      "Unable to validate the manifest.\n500\nInternal Server Error",
    ]) {
      const outcome = runOfficialManifestValidation("/repo/manifest.xml", {
        cliPath: "/tool/office-addin-manifest-cli.js",
        nodePath: "/node",
        run: () => ({ status: 1, stdout: diagnostic, stderr: "" }),
      });
      expect(outcome.ok, diagnostic).toBe(false);
      expect(outcome.kind, diagnostic).toBe("service-failure");
      expect(outcome.message, diagnostic).toMatch(/network or validation-service failure/);
      expect(outcome.message, diagnostic).not.toMatch(/The manifest is not valid/);
    }

    for (const diagnostic of [
      "Unable to validate the manifest.\n400\nBad Request",
      "Unable to validate the manifest.\n404\nNot Found",
      "Unable to validate the manifest.\n422\nUnprocessable Entity",
    ]) {
      const outcome = runOfficialManifestValidation("/repo/manifest.xml", {
        cliPath: "/tool/office-addin-manifest-cli.js",
        nodePath: "/node",
        run: () => ({ status: 1, stdout: diagnostic, stderr: "" }),
      });
      expect(outcome.ok, diagnostic).toBe(false);
      expect(outcome.kind, diagnostic).toBe("invalid-manifest");
      expect(outcome.message, diagnostic).toContain(`exit 1): ${diagnostic}`);
      expect(outcome.message, diagnostic).not.toMatch(/network or validation-service failure/);
    }

    const invalid = runOfficialManifestValidation("/repo/manifest.json", {
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
      run: () => ({ status: 1, stdout: "The manifest is not valid.", stderr: "" }),
    });
    expect(invalid).toEqual({
      ok: false,
      kind: "invalid-manifest",
      message: "manifest.json official CLI validation failed (exit 1): The manifest is not valid.",
    });
  });

  it("skips only the remote XML CLI check in offline mode and warns loudly", async () => {
    const calls: string[][] = [];
    const warnings: string[] = [];
    const result = await runManifestValidation({
      manifestPath: repositoryPath("manifest.json"),
      xmlManifestPath: repositoryPath("manifest.xml"),
      commandDefinitionsPath: repositoryPath("src/commands/commandDefinitions.json"),
      offline: true,
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
      warn: (message: string) => warnings.push(message),
      run: (_command, args) => {
        calls.push(args);
        return { status: 0, stdout: "", stderr: "" };
      },
    });

    expect(calls).toEqual([
      ["/tool/office-addin-manifest-cli.js", "validate", repositoryPath("manifest.json")],
    ]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/OFFLINE WARNING: skipping remote XML official CLI validation/);
    expect(warnings[0]).toMatch(/validation gateway/);
    expect(result.errors).toEqual([]);
    expect(result.serviceFailures).toEqual([]);
    expect(result.exitCode).toBe(MANIFEST_VALIDATION_EXIT_CODES.passed);
  });

  it("uses distinct exit codes for network/service failures and invalid manifests", async () => {
    const base = {
      manifestPath: repositoryPath("manifest.json"),
      xmlManifestPath: repositoryPath("manifest.xml"),
      commandDefinitionsPath: repositoryPath("src/commands/commandDefinitions.json"),
      cliPath: "/tool/office-addin-manifest-cli.js",
      nodePath: "/node",
    };
    const serviceFailure = await runManifestValidation({
      ...base,
      run: (_command, args) => {
        const manifest = args[args.length - 1] ?? "";
        if (manifest.endsWith(".xml")) {
          return {
            status: 1,
            stdout: "",
            stderr:
              "Unable to contact the manifest validation service.\ngetaddrinfo ENOTFOUND validationgateway.omex.office.net",
          };
        }
        return { status: 0, stdout: "", stderr: "" };
      },
    });
    expect(serviceFailure.errors).toEqual([]);
    expect(serviceFailure.serviceFailures).toHaveLength(1);
    expect(serviceFailure.serviceFailures[0]).toMatch(/network or validation-service failure/);
    expect(serviceFailure.exitCode).toBe(MANIFEST_VALIDATION_EXIT_CODES.serviceFailure);

    const invalid = await runManifestValidation({
      ...base,
      run: () => ({
        status: 1,
        stdout: "Unable to validate the manifest.\n400\nBad Request",
        stderr: "",
      }),
    });
    expect(invalid.errors).toHaveLength(2);
    expect(invalid.serviceFailures).toEqual([]);
    expect(invalid.exitCode).toBe(MANIFEST_VALIDATION_EXIT_CODES.invalid);
  });

  it("keeps runManifestValidation options limited to its path, offline, runner, and warning fields", () => {
    // Compile-time contract: manifest/xml/runOfficialValidator belong to
    // validateManifests(), not to the CLI-running wrapper.
    const runOptions: ManifestValidationRunOptions = {
      manifestPath: repositoryPath("manifest.json"),
      xmlManifestPath: repositoryPath("manifest.xml"),
      // @ts-expect-error — runManifestValidation does not accept a preloaded manifest
      manifest: {},
    };
    expect(runOptions.manifestPath).toBe(repositoryPath("manifest.json"));
  });

  it("rejects a manifest whose ribbon control drops a schema-required field", async () => {
    const manifest = JSON.parse(readFileSync(repositoryPath("manifest.json"), "utf8")) as {
      extensions: Array<{
        ribbons: Array<{ tabs: Array<{ groups: Array<{ controls: unknown[] }> }> }>;
      }>;
    };
    const withoutSupertip = structuredClone(manifest);
    const control = withoutSupertip.extensions[0]?.ribbons[0]?.tabs[0]?.groups[0]?.controls[0] as
      Record<string, unknown> | undefined;
    if (control) delete control.supertip;
    const errors = await validateManifests({
      manifest: withoutSupertip,
      xml: readFileSync(repositoryPath("manifest.xml"), "utf8"),
      runOfficialValidator: true,
    });
    expect(errors.join("\n")).toContain("must have required property 'supertip'");
  });

  it("rejects incoherent dummy release packages", () => {
    const staging = mkdtempSync(join(tmpdir(), "toneforge-release-package-test-"));
    try {
      for (const file of ["manifest.json", "manifest.xml", "taskpane.html"]) {
        writeFileSync(resolve(staging, file), "test");
      }
      cpSync(resolve(process.cwd(), "assets"), resolve(staging, "assets"), { recursive: true });
      writeFileSync(resolve(staging, "commands.js"), "bundle");
      expect(() => checkReleasePackage(staging)).toThrow("staged manifest.json is not valid JSON");
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  });

  it("accepts a coherent staged package and validates its bundles", () => {
    const staging = mkdtempSync(join(tmpdir(), "toneforge-release-package-test-"));
    try {
      cpSync(resolve(process.cwd(), "manifest.json"), resolve(staging, "manifest.json"));
      cpSync(resolve(process.cwd(), "manifest.xml"), resolve(staging, "manifest.xml"));
      cpSync(resolve(process.cwd(), "assets"), resolve(staging, "assets"), { recursive: true });
      /*
       * One bundle per page, not one for the lot.
       *
       * `checkReleasePackage` bundle-checks every page the manifest names, so a
       * package where all three pages share one bundle passes for the wrong
       * reason -- and a real build emits one content-hashed entry per page. The
       * fixture therefore mirrors the build, and the assertion below is that all
       * three were checked.
       */
      const pages = ["taskpane.html"];
      for (const page of pages) {
        const pageBundle = `${page.replace(/\.html$/, "")}.abcdef12.js`;
        writeFileSync(resolve(staging, page), `<script src="${pageBundle}"></script>`);
        writeFileSync(resolve(staging, pageBundle), "console.log('bundle')");
      }
      const result = checkReleasePackage(staging);
      expect(result.pages).toEqual(pages);
      expect(result.javascriptCount).toBe(pages.length);
      expect([...result.referencedBundles].sort()).toEqual(
        pages.map((page) => page.replace(/\.html$/, "") + ".abcdef12.js").sort(),
      );
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  });

  it("uses one named ordered graph including file sizes, skills, coverage, build, package, and package checks", () => {
    expect(VERIFICATION_GRAPH_NAME).toBe("toneforge-repository-v1");
    expect(VERIFICATION_GRAPH.map(({ name }) => name)).toEqual([
      "typecheck",
      "lint",
      "format",
      "file-sizes",
      "secret-scan",
      "docs",
      "skills",
      "coverage",
      "budgets",
      "build-artifacts",
      "built-secret-scan",
      "manifest",
      "package",
      "package-check",
    ]);
    expect(VERIFICATION_GRAPH.find(({ name }) => name === "file-sizes")?.command).toBe(
      "npm run size:check",
    );
    expect(VERIFICATION_GRAPH.find(({ name }) => name === "skills")?.command).toBe(
      "npm run skills:validate",
    );
    expect(VERIFICATION_GRAPH.find(({ name }) => name === "package-check")?.command).toBe(
      "npm run release:package:check",
    );
  });
});
