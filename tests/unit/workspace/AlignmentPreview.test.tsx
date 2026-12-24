// @vitest-environment jsdom
/** "Make this match": the preview is shown first and only Apply writes. */
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsistencyIssue } from "../../../src/analysis/consistency/contracts/report";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { useValueAlignment } from "../../../src/taskpane/workspace/useValueAlignment";

const service = vi.hoisted(() => ({ propose: vi.fn(), apply: vi.fn() }));

vi.mock("../../../src/taskpane/workspace/services/valueAlignmentService", () => ({
  proposeValueAlignment: service.propose,
  applyProposedValue: service.apply,
}));

afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());

const PROPOSAL = { ok: true, preview: "12 weeks → 14 weeks (5.2)", dependantsNote: "Note." };

async function open(store = createWorkspaceStore()) {
  const hook = renderHook(() => useValueAlignment(store));
  await act(async () => {
    hook.result.current.open("k", {} as ConsistencyIssue, "left");
  });
  return hook;
}

describe("value alignment preview", () => {
  it("shows the change and writes nothing until Apply", async () => {
    service.propose.mockResolvedValue(PROPOSAL);
    service.apply.mockResolvedValue({ applied: true, refusal: null });
    const store = createWorkspaceStore();
    const setStatus = vi.spyOn(store, "setStatus");
    const hook = await open(store);
    render(<>{hook.result.current.panelFor("k")}</>);

    expect(screen.getByText("12 weeks → 14 weeks (5.2)")).toBeTruthy();
    expect(screen.getByText("Note.")).toBeTruthy();
    expect(service.apply).not.toHaveBeenCalled();
    expect(hook.result.current.panelFor("other")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply this change" }));
    });
    expect(service.apply).toHaveBeenCalledWith(PROPOSAL);
    expect(setStatus).toHaveBeenCalledWith("k", "needsRecheck", "The value was changed to match.");
  });

  it("shows why a write was refused and leaves the item open", async () => {
    service.propose.mockResolvedValue(PROPOSAL);
    service.apply.mockResolvedValue({ applied: false, refusal: "That text has moved." });
    const store = createWorkspaceStore();
    const setStatus = vi.spyOn(store, "setStatus");
    const hook = await open(store);
    render(<>{hook.result.current.panelFor("k")}</>);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply this change" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("That text has moved.");
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("states the reason when there is nothing to propose", async () => {
    service.propose.mockRejectedValue(new Error("The document could not be read."));
    const hook = await open();
    render(<>{hook.result.current.panelFor("k")}</>);

    expect(screen.getByRole("alert").textContent).toBe("The document could not be read.");
  });
});
