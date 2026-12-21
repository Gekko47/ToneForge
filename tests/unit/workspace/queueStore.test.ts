import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import type { EngineId, ItemStatus } from "../../../src/taskpane/workspace/statuses";
import { sampleReviewItem } from "../../fixtures/reviewItems";

function item(
  key: string,
  engine: EngineId = "style",
  overrides: Partial<ReviewItem> = {},
): ReviewItem {
  return sampleReviewItem({ key, engine, ...overrides });
}

describe("createWorkspaceStore", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps independent stores with no module singleton", () => {
    const first = createWorkspaceStore();
    const second = createWorkspaceStore();
    first.setItems("style", [item("a")]);
    expect(first.getSnapshot().items.map((entry) => entry.key)).toEqual(["a"]);
    expect(second.getSnapshot().items).toEqual([]);
  });

  it("publishes stable snapshots and stops after unsubscribe", () => {
    const store = createWorkspaceStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const before = store.getSnapshot();
    expect(store.getSnapshot()).toBe(before);
    expect(store.getServerSnapshot()).toBe(before);

    store.setItems("style", [item("a")]);
    expect(listener).toHaveBeenCalledTimes(1);
    const after = store.getSnapshot();
    expect(after).not.toBe(before);
    expect(store.getSnapshot()).toBe(after);
    expect(store.getServerSnapshot()).toBe(after);
    expect(after.itemsByEngine.style.map((entry) => entry.key)).toEqual(["a"]);

    unsubscribe();
    store.setItems("tone", [item("b", "tone")]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("preserves status and note for keys that persist across setItems", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [item("keep"), item("gone")]);
    store.setItems("tone", [item("other", "tone")]);
    store.setStatus("keep", "acknowledged", "Intentional wording.");
    store.setStatus("other", "fixed");

    store.setItems("style", [item("keep", "style", { headline: "Updated" }), item("fresh")]);

    expect(store.getSnapshot().items.map((entry) => entry.key)).toEqual(["keep", "fresh", "other"]);
    expect(store.getStatus("keep")).toBe("acknowledged");
    expect(store.getNote("keep")).toBe("Intentional wording.");
    expect(store.getStatus("fresh")).toBe("open");
    expect(store.getNote("fresh")).toBeUndefined();
    expect(store.getStatus("gone")).toBeUndefined();
    expect(store.getStatus("other")).toBe("fixed");
    expect(store.counts()).toEqual({ open: 1, resolved: 2 });
  });

  it("records status and note, ignores unknown keys and invalid statuses", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [item("a")]);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setStatus("a", "fixed", "Replacement applied.");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getStatus("a")).toBe("fixed");
    expect(store.getNote("a")).toBe("Replacement applied.");

    store.setStatus("a", "fixed", "Replacement applied.");
    expect(listener).toHaveBeenCalledTimes(1);

    store.setStatus("missing", "fixed");
    expect(listener).toHaveBeenCalledTimes(1);

    store.setStatus("a", "fixed");
    expect(store.getStatus("a")).toBe("fixed");
    expect(store.getNote("a")).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(2);

    expect(() => store.setStatus("a", "bogus" as ItemStatus)).toThrow();
    expect(store.getStatus("a")).toBe("fixed");
  });

  it("finds the next open item and wraps around", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [item("a"), item("b")]);
    store.setItems("tone", [item("c", "tone")]);

    expect(store.nextOpen()).toBe("a");
    expect(store.nextOpen("a")).toBe("b");
    expect(store.nextOpen("c")).toBe("a");
    expect(store.nextOpen("missing")).toBe("a");

    store.setStatus("b", "fixed");
    expect(store.nextOpen("a")).toBe("c");
    expect(store.nextOpen("b")).toBe("c");
    expect(store.nextOpen("c")).toBe("a");

    store.setStatus("a", "acknowledged");
    store.setStatus("c", "notAnIssue");
    expect(store.nextOpen()).toBeNull();
    expect(store.nextOpen("a")).toBeNull();
  });

  it("filters by engine, section, priority and status", () => {
    const store = createWorkspaceStore();
    const styled = item("a", "style", {
      priority: "high",
      passages: [
        {
          role: "this",
          label: "Section 2",
          excerpt: "x",
          locator: { section: "2" },
        },
      ],
    });
    const toned = item("b", "tone", {
      priority: "medium",
      passages: [
        {
          role: "this",
          label: "Section 5.1",
          excerpt: "y",
          locator: { sectionPath: ["5", "5.1"] },
        },
      ],
    });
    const substance = item("c", "substance", {
      priority: "low",
      passages: [
        {
          role: "this",
          label: "Section 4",
          excerpt: "z",
          locator: { section: "4" },
        },
      ],
    });
    store.setItems("style", [styled]);
    store.setItems("tone", [toned]);
    store.setItems("substance", [substance]);
    store.setStatus("b", "acknowledged");

    const keys = (filters?: Parameters<typeof store.filterItems>[0]): string[] =>
      store.filterItems(filters).map((entry) => entry.key);

    expect(keys()).toEqual(["a", "b", "c"]);
    expect(keys({ engine: "style" })).toEqual(["a"]);
    expect(keys({ priority: "medium" })).toEqual(["b"]);
    expect(keys({ section: "2" })).toEqual(["a"]);
    expect(keys({ section: "5.1" })).toEqual(["b"]);
    expect(keys({ section: "5" })).toEqual(["b"]);
    expect(keys({ status: "open" })).toEqual(["a", "c"]);
    expect(keys({ status: "resolved" })).toEqual(["b"]);
    expect(keys({ status: "acknowledged" })).toEqual(["b"]);
    expect(keys({ status: "all" })).toEqual(["a", "b", "c"]);
    expect(keys({ engine: "tone", status: "open" })).toEqual([]);
  });

  it("counts fixed, acknowledged and not-an-issue as resolved", () => {
    const store = createWorkspaceStore();
    const statuses: ItemStatus[] = [
      "open",
      "fixed",
      "acknowledged",
      "notAnIssue",
      "deferred",
      "needsRecheck",
    ];
    store.setItems(
      "style",
      statuses.map((_status, index) => item(`k${index}`, "style")),
    );
    statuses.forEach((status, index) => {
      store.setStatus(`k${index}`, status);
    });
    expect(store.counts()).toEqual({ open: 3, resolved: 3 });
    expect(store.getSnapshot().counts).toEqual({ open: 3, resolved: 3 });
  });

  it("throttles progress writes to one publish per 100 ms and keeps each engine", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));
    const store = createWorkspaceStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.setProgress("style", { fraction: 0.1, message: "one" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().progress.style?.fraction).toBe(0.1);

    store.setProgress({ engine: "tone", fraction: 0.2, message: "tone one" });
    store.setProgress("style", { fraction: 0.5, message: "style two" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().progress.style?.fraction).toBe(0.1);

    vi.advanceTimersByTime(100);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().progress.tone?.fraction).toBe(0.2);
    expect(store.getSnapshot().progress.style?.fraction).toBe(0.5);
    expect(store.getSnapshot().progress.style?.message).toBe("style two");

    store.setProgress("style", { fraction: 0.6 });
    expect(listener).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(99);
    expect(listener).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().progress.style?.fraction).toBe(0.6);
  });

  it("drops pending work and ignores mutation after dispose", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));
    const store = createWorkspaceStore();
    store.setItems("style", [item("a")]);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setProgress("style", { fraction: 0.1 });
    expect(listener).toHaveBeenCalledTimes(1);
    store.setProgress("style", { fraction: 0.2 });
    const before = store.getSnapshot();
    store.dispose();
    vi.advanceTimersByTime(200);
    expect(listener).toHaveBeenCalledTimes(1);

    store.setItems("tone", [item("new", "tone")]);
    store.setStatus("a", "fixed");
    store.setProgress("style", { fraction: 0.9 });
    expect(store.getSnapshot()).toBe(before);
    expect(store.getSnapshot().progress.style?.fraction).toBe(0.1);

    const lateListener = vi.fn();
    const unsubscribe = store.subscribe(lateListener);
    unsubscribe();
    expect(lateListener).not.toHaveBeenCalled();
  });
});
