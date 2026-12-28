/** The pane's visibility, including on hosts that offer none of it (ADR-0193). */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  showTaskpane,
  watchTaskpaneVisibility,
} from "../../../../src/shared/office/taskpaneVisibility";

function installOffice(addin: unknown): void {
  (globalThis as { Office?: unknown }).Office = addin === undefined ? {} : { addin };
}

describe("task-pane visibility", () => {
  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = undefined;
    vi.restoreAllMocks();
  });

  it("reports there is nothing to watch on a host with no addin at all", async () => {
    // A host without a shared runtime has no `Office.addin`, and absence must be
    // an answer rather than a throw: the page still reads on mount.
    expect(await watchTaskpaneVisibility(() => undefined)).toBeNull();
  });

  it("reports nothing to watch when the host exposes no addin object", async () => {
    installOffice(undefined);
    expect(await watchTaskpaneVisibility(() => undefined)).toBeNull();
  });

  it("reports nothing to watch when the host exposes the object but not the event", async () => {
    installOffice({ showAsTaskpane: vi.fn() });
    expect(await watchTaskpaneVisibility(() => undefined)).toBeNull();
  });

  it("returns the host's own deregister handler, so teardown is the host's decision", async () => {
    const remove = vi.fn(async () => undefined);
    installOffice({ onVisibilityModeChanged: vi.fn(async () => remove) });

    const handler = await watchTaskpaneVisibility(() => undefined);

    expect(handler).toBe(remove);
  });

  /** A host that reports each change before the call that made it finishes, as Word 16.0 does. */
  function installHost(): { calls: string[]; close: () => void } {
    let tell: (mode: string) => void = () => undefined;
    const calls: string[] = [];
    installOffice({
      onVisibilityModeChanged: async (handler: (m: { visibilityMode: string }) => void) => {
        tell = (visibilityMode) => handler({ visibilityMode });
        return async () => undefined;
      },
      hide: async () => {
        calls.push("hide");
        tell("Hidden");
      },
      showAsTaskpane: async () => {
        calls.push("show");
        tell("Taskpane");
      },
    });
    return { calls, close: () => tell("Hidden") };
  }

  it("tells opening from closing", async () => {
    const seen: string[] = [];
    const host = installHost();
    await watchTaskpaneVisibility(
      () => seen.push("shown"),
      () => seen.push("closed"),
    );
    host.close();
    expect(seen).toEqual(["closed"]);
  });

  it("hides the pane before showing it, so a collapsed one opens, and calls that no close", async () => {
    const seen: string[] = [];
    const host = installHost();
    await watchTaskpaneVisibility(
      () => seen.push("shown"),
      () => seen.push("closed"),
    );
    expect(await showTaskpane()).toBe(true);
    expect(host.calls).toEqual(["hide", "show"]);
    expect(seen).toEqual(["shown"]);

    host.close();
    expect(seen).toEqual(["shown", "closed"]);
  });

  it("says when the host cannot show the pane, and still hears it close afterwards", async () => {
    expect(await showTaskpane()).toBe(false);
    installOffice({ hide: vi.fn().mockRejectedValue(new Error("no")), showAsTaskpane: vi.fn() });
    expect(await showTaskpane()).toBe(false);

    const closed = vi.fn();
    const host = installHost();
    await watchTaskpaneVisibility(() => undefined, closed);
    host.close();
    expect(closed).toHaveBeenCalledOnce();
  });

  it("declines rather than throwing when the host refuses the subscription", async () => {
    installOffice({
      onVisibilityModeChanged: vi.fn(async () => {
        throw new Error("not supported");
      }),
    });

    await expect(watchTaskpaneVisibility(() => undefined)).resolves.toBeNull();
  });
});
