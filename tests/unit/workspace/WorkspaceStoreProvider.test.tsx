import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  WorkspaceStoreProvider,
  useWorkspaceContext,
  type WorkspaceContextValue,
} from "../../../src/taskpane/workspace/WorkspaceStoreProvider";
import { sampleReviewItem } from "../../fixtures/reviewItems";

function Probe({
  onContext,
}: {
  onContext?: (value: WorkspaceContextValue) => void;
}): React.ReactNode {
  const value = useWorkspaceContext();
  onContext?.(value);
  return (
    <div>
      <p data-testid="store-count">{value.store.getSnapshot().items.length}</p>
      <p data-testid="consistency">{value.consistencyResult === null ? "none" : "report"}</p>
      <button
        type="button"
        onClick={() => {
          value.setConsistencyResult({ revision: "r1" } as never);
        }}
      >
        Set report
      </button>
    </div>
  );
}

describe("WorkspaceStoreProvider", () => {
  it("owns one store per mounted provider and disposes it on unmount", async () => {
    const seen: WorkspaceContextValue[] = [];
    const { rerender, unmount } = render(
      <WorkspaceStoreProvider>
        <Probe onContext={(value) => seen.push(value)} />
      </WorkspaceStoreProvider>,
    );
    rerender(
      <WorkspaceStoreProvider>
        <Probe onContext={(value) => seen.push(value)} />
      </WorkspaceStoreProvider>,
    );

    const stores = new Set(seen.map((value) => value.store));
    expect(stores.size).toBe(1);
    const store = seen[0]?.store;
    expect(store).toBeDefined();
    if (store === undefined) return;

    unmount();
    await Promise.resolve();
    store.setItems("style", [sampleReviewItem()]);
    expect(store.getSnapshot().items).toEqual([]);
  });

  it("keeps a usable store through StrictMode's extra mount", async () => {
    const seen: WorkspaceContextValue[] = [];
    render(
      <React.StrictMode>
        <WorkspaceStoreProvider>
          <Probe onContext={(value) => seen.push(value)} />
        </WorkspaceStoreProvider>
      </React.StrictMode>,
    );
    await Promise.resolve();
    const store = seen.at(-1)?.store;
    store?.setItems("style", [sampleReviewItem()]);
    expect(store?.getSnapshot().items).toHaveLength(1);
  });

  it("gives two mounted providers independent stores", () => {
    const seen: WorkspaceContextValue[] = [];
    render(
      <>
        <WorkspaceStoreProvider>
          <Probe onContext={(value) => seen.push(value)} />
        </WorkspaceStoreProvider>
        <WorkspaceStoreProvider>
          <Probe onContext={(value) => seen.push(value)} />
        </WorkspaceStoreProvider>
      </>,
    );

    expect(new Set(seen.map((value) => value.store)).size).toBe(2);
  });

  it("keeps the lifted consistency report across child swaps", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <WorkspaceStoreProvider>
        <Probe />
      </WorkspaceStoreProvider>,
    );
    expect(screen.getByTestId("consistency")).toHaveTextContent("none");
    await user.click(screen.getByRole("button", { name: "Set report" }));
    expect(screen.getByTestId("consistency")).toHaveTextContent("report");

    rerender(
      <WorkspaceStoreProvider>
        <div>switched shell</div>
      </WorkspaceStoreProvider>,
    );
    rerender(
      <WorkspaceStoreProvider>
        <Probe />
      </WorkspaceStoreProvider>,
    );
    expect(screen.getByTestId("consistency")).toHaveTextContent("report");
  });

  it("refuses to be read outside its provider", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow(/WorkspaceStoreProvider/);
    error.mockRestore();
  });
});
