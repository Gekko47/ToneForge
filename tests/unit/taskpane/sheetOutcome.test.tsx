/** After a refusal nothing may still claim an earlier change. */
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { useSheetNavigation } from "../../../src/taskpane/workspace/useSheetNavigation";

describe("the last decision's result", () => {
  it("goes when the next decision is refused, and a refusal can be cleared", async () => {
    const store = createWorkspaceStore();
    const { result } = renderHook(
      () => useSheetNavigation({ store, items: [], onLeave: () => undefined }),
      { wrapper: AnnouncementProvider },
    );
    const changed = "Changed 1 place, tracked in Word.";
    act(() => result.current.report({ key: "a", text: changed }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(changed));

    act(() => result.current.report({ key: "b", refused: true, text: "Refused." }));

    expect(result.current.outcome?.text).toBe("Refused.");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    act(() => result.current.report(null));
    expect(result.current.outcome).toBeNull();
  });
});
