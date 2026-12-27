import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  associateCommandActions,
  COMMAND_REGISTRY,
  duplicateNavigationTargets,
  openFindings,
  openProfile,
  openSemanticReview,
  openTroubleshooting,
  reviewForConsistency,
  scanNow,
  ToneForgeSemantic,
} from "../../../src/commands/commands";
import { consumeTaskpaneTarget } from "../../../src/shared/office/taskpaneNavigation";

function setOffice(value: unknown): void {
  (globalThis as { Office?: unknown }).Office = value;
}

describe("command entry points", () => {
  // A request waits in memory, so one test could hand its own to the next.
  beforeEach(() => {
    consumeTaskpaneTarget();
  });

  afterEach(() => {
    setOffice(undefined);
    vi.restoreAllMocks();
  });

  it("does nothing when the Office action registry is unavailable", () => {
    setOffice({});
    expect(() => associateCommandActions()).not.toThrow();
  });

  it("associates every typed registry command and completes events", async () => {
    const associate = vi.fn();
    setOffice({ actions: { associate } });
    associateCommandActions();
    expect(associate).toHaveBeenCalledTimes(COMMAND_REGISTRY.length);
    expect(associate.mock.calls.map(([id]) => id)).toEqual(COMMAND_REGISTRY.map(({ id }) => id));
    const scan = associate.mock.calls.find(([id]) => id === "ToneForgeScan");
    const handler = scan?.[1] as (event: { completed: () => void }) => Promise<void>;
    const completed = vi.fn();
    await handler({ completed });
    expect(completed).toHaveBeenCalledOnce();
  });

  it("keeps registry destinations and manifest action kinds explicit", () => {
    expect(
      COMMAND_REGISTRY.map(({ id, label, jsonAction, xmlAction, navigationTarget }) => ({
        id,
        label,
        jsonAction,
        xmlAction,
        navigationTarget,
      })),
    ).toEqual([
      {
        id: "ToneForgeScan",
        label: "Full review",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "review",
      },
      {
        id: "ToneForgeFindings",
        label: "Open findings",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "findings",
      },
      {
        id: "ToneForgeReview",
        label: "Substance",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "ai-review",
      },
      {
        id: "ToneForgeProfile",
        label: "Profile",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "profile",
      },
      {
        id: "ToneForgeGovernancePolicy",
        label: "Protection",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "governance-policy",
      },
      {
        id: "ToneForgeTroubleshooting",
        label: "Help",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "debugging",
      },
      {
        id: "ToneForgeSemantic",
        label: "Selection",
        jsonAction: "executeFunction",
        xmlAction: "ExecuteFunction",
        navigationTarget: "semantic-review",
      },
    ]);
  });

  /**
   * Two ribbon buttons that open the same page are indistinguishable and
   * misleading about what the add-in can do. "Active Profile" and "Edit
   * Profile" both opened the profile page; "Review Selection" and "Review
   * Document" both opened a whole-document review that ignores the selection.
   */
  it("gives every command a distinct destination", () => {
    expect(duplicateNavigationTargets()).toEqual([]);
  });

  it("opens the requested task-pane destinations", async () => {
    const showAsTaskpane = vi.fn().mockResolvedValue(undefined);
    setOffice({ addin: { showAsTaskpane } });
    await openFindings();
    expect(consumeTaskpaneTarget()).toEqual({ target: "findings" });
    await reviewForConsistency();
    expect(consumeTaskpaneTarget()).toEqual({ target: "ai-review" });
    await openProfile();
    expect(consumeTaskpaneTarget()).toEqual({ target: "profile" });
    await openTroubleshooting();
    expect(consumeTaskpaneTarget()).toEqual({ target: "debugging" });
  });

  it("opens the pane from every command, after sending it to its page", async () => {
    const showAsTaskpane = vi.fn(async () => {
      expect(consumeTaskpaneTarget()).not.toBeNull();
    });
    setOffice({ addin: { showAsTaskpane, hide: vi.fn().mockResolvedValue(undefined) } });

    for (const { handler } of COMMAND_REGISTRY) await handler();

    expect(showAsTaskpane).toHaveBeenCalledTimes(COMMAND_REGISTRY.length);
  });

  /**
   * The context-menu entry point. The user right-clicked one specific piece of
   * text, so the instruction carries that read with it — otherwise the gesture
   * that brought them to the pane has to be repeated by hand.
   */
  it("asks the pane to read the selection for the semantic command", async () => {
    setOffice({ addin: { showAsTaskpane: vi.fn().mockResolvedValue(undefined) } });
    await openSemanticReview();
    expect(consumeTaskpaneTarget()).toEqual({
      target: "semantic-review",
      action: "read-selection",
    });
  });

  it("resolves the XML manifest's onAction name to the same destination", async () => {
    // The XML manifest resolves `onAction` against a global, not against the
    // JSON action registry, so this alias has to reach the same place. If the
    // two manifests could open different pages, sideloading one of them would
    // silently ship a different product.
    setOffice({ addin: { showAsTaskpane: vi.fn().mockResolvedValue(undefined) } });
    await ToneForgeSemantic();
    expect(consumeTaskpaneTarget()).toEqual({
      target: "semantic-review",
      action: "read-selection",
    });
  });

  /**
   * "Scan Now" used to open the governance page and stop, so pressing a button
   * with that label got a page and required a second press to actually scan.
   */
  it("asks the pane to scan, not merely to open, for Scan Now", async () => {
    setOffice({ addin: { showAsTaskpane: vi.fn().mockResolvedValue(undefined) } });
    await scanNow();
    expect(consumeTaskpaneTarget()).toEqual({ target: "review", action: "scan" });
  });

  it("falls back safely when Office is unavailable", async () => {
    setOffice(undefined);
    await reviewForConsistency();
    // The destination is still recorded, so the pane opens on AI Review when the
    // host eventually provides it rather than losing the user's intent.
    expect(consumeTaskpaneTarget()).toEqual({ target: "ai-review" });
  });

  it("exposes every XML ExecuteFunction name on the global commands entry point", () => {
    const xml = readFileSync("manifest.xml", "utf8").replace(/<!--[\s\S]*?-->/g, "");
    const names = [
      ...new Set(
        [...xml.matchAll(/<FunctionName>([^<]+)<\/FunctionName>/g)].map((match) =>
          (match[1] ?? "").trim(),
        ),
      ),
    ];
    expect(names.length).toBeGreaterThan(0);
    names.forEach((name) => {
      expect(typeof (globalThis as Record<string, unknown>)[name], `${name} must be global`).toBe(
        "function",
      );
    });
  });

  it("registers the command actions when Office becomes ready", async () => {
    const onReady = vi.fn();
    setOffice({ onReady });
    vi.resetModules();
    await import("../../../src/commands/commands");
    expect(onReady).toHaveBeenCalledOnce();
  });
});
