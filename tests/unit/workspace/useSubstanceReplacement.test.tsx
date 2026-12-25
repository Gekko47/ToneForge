// @vitest-environment jsdom
/** Rewording a statement from a Substance card: facts checked, no tone movement. */
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { useSubstanceReplacement } from "../../../src/taskpane/workspace/useSubstanceReplacement";

const service = vi.hoisted(() => ({
  read: vi.fn(),
  apply: vi.fn(),
}));

vi.mock("../../../src/taskpane/workspace/services/semanticService", async (actual) => ({
  ...(await actual<object>()),
  readReplacementTarget: service.read,
  applyAuthorReplacement: service.apply,
}));

afterEach(cleanup);

async function open(possibleWording?: string) {
  const store = createWorkspaceStore();
  const hook = renderHook(() => useSubstanceReplacement(store));
  await act(async () => {
    hook.result.current.open(
      { key: "k", excerpt: "It took 40 days.", keep: "It took 60 days.", possibleWording },
      () => Promise.resolve(),
    );
  });
  return hook;
}

describe("useSubstanceReplacement", () => {
  it("opens on the passage, offers the possible wording and applies it as the author's", async () => {
    service.read.mockResolvedValue({
      status: "ok",
      target: { original: "It took 40 days.", scope: {} },
    });
    service.apply.mockResolvedValue({ applied: true, refusal: null });
    const hook = await open("In total it took 40 days.");
    render(<>{hook.result.current.panelFor("k", {})}</>);
    expect(screen.getByText("Possible wording to match the rest of the document.")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply my replacement" }));
    });
    expect(service.apply).toHaveBeenCalledWith(
      expect.objectContaining({ replacement: "In total it took 40 days.", source: "user" }),
    );
    expect(screen.queryByText(/expected/i)).toBeNull();
    expect(hook.result.current.panelFor("other", {})).toBeNull();
  });

  it("says why the passage could not be opened", async () => {
    service.read.mockResolvedValue({ status: "unavailable", reason: "Go there first." });
    const hook = await open();
    render(<>{hook.result.current.panelFor("k", {})}</>);
    expect(screen.getByRole("alert").textContent).toBe("Go there first.");
  });

  it("reports a failure to reach the document", async () => {
    service.read.mockRejectedValue(new Error("the host said no"));
    const hook = await open();
    render(<>{hook.result.current.panelFor("k", {})}</>);
    expect(screen.getByRole("alert").textContent).toBe("the host said no");
  });
});
