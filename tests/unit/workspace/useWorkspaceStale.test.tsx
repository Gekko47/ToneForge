import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { useWorkspaceStale } from "../../../src/taskpane/workspace/useWorkspaceStale";

const structure = { blocks: [] } as never;

async function mounted(refreshStyle: () => Promise<boolean>) {
  const readStructure = vi.fn(async () => structure);
  const store = createWorkspaceStore();
  const report = {};
  const { result } = renderHook(() =>
    useWorkspaceStale({
      store,
      styleReport: report,
      retryStyle: () => undefined,
      refreshStyle,
      readStructure,
    }),
  );
  await waitFor(() => expect(result.current.structure).not.toBeNull());
  readStructure.mockClear();
  return { result, readStructure };
}

describe("the out-of-date check", () => {
  it("leaves the reading to a new Style scan", async () => {
    const { result, readStructure } = await mounted(async () => true);
    await act(async () => result.current.check());
    expect(readStructure).not.toHaveBeenCalled();
  });

  it("reads for itself when Style was not scanned again", async () => {
    const { result, readStructure } = await mounted(async () => false);
    await act(async () => result.current.check());
    expect(readStructure).toHaveBeenCalledTimes(1);
  });
});
