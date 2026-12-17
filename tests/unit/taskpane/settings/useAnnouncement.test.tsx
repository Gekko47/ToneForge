import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useAnnouncement } from "../../../../src/taskpane/settings/useAnnouncement";

describe("useAnnouncement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays silent until the quiet period elapses", () => {
    const { result } = renderHook(() => useAnnouncement(400));

    act(() => {
      result.current.announce("Scan complete.");
    });
    expect(result.current.message).toBeNull();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("Scan complete.");
  });

  it("collapses a burst of updates into the most recent message", () => {
    const { result } = renderHook(() => useAnnouncement(400));

    act(() => {
      result.current.announce("Scanning…");
      result.current.announce("Scan complete.");
      result.current.announce("Plan ready.");
      vi.advanceTimersByTime(400);
    });

    expect(result.current.message).toBe("Plan ready.");
  });

  it("drops a pending message when cleared", () => {
    const { result } = renderHook(() => useAnnouncement(400));

    act(() => {
      result.current.announce("Draft published.");
      result.current.clear();
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.message).toBeNull();
  });

  it("cancels only the pending message owned by the caller and keeps the settled message", () => {
    const { result } = renderHook(() => useAnnouncement(400));
    const ownerA = {};
    const ownerB = {};

    act(() => {
      result.current.announce("First.", ownerA);
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("First.");

    act(() => {
      result.current.announce("Second.", ownerA);
      result.current.cancelPending(ownerB);
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("Second.");

    act(() => {
      result.current.announce("Third.", ownerA);
      result.current.cancelPending(ownerA);
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("Second.");
  });

  it("keeps the controller and its callbacks stable across rerenders", () => {
    const { result, rerender } = renderHook(() => useAnnouncement(400));
    const first = result.current;
    act(() => {
      result.current.announce("Scan complete.");
    });
    rerender();
    expect(result.current).toBe(first);
    expect(result.current.announce).toBe(first.announce);
    expect(result.current.cancelPending).toBe(first.cancelPending);
    expect(result.current.clear).toBe(first.clear);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("Scan complete.");
  });

  it("keeps a pending announcement across an unchanged rerender", () => {
    const { result, rerender } = renderHook(() => useAnnouncement(400));
    act(() => {
      result.current.announce("Profile saved.");
    });
    rerender();
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.message).toBe("Profile saved.");
  });
});
