import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import {
  AnnouncementProvider,
  useShellAnnouncementOnChange,
  useShellAnnouncer,
} from "../../../../src/taskpane/shell/announcementContext";

function AnnouncingSurface({ message }: { message: string | null }) {
  useShellAnnouncementOnChange(message);
  return null;
}

function ProviderWithSurface({
  message,
  mounted = true,
}: {
  message: string | null;
  mounted?: boolean;
}) {
  return (
    <AnnouncementProvider>
      {mounted ? <AnnouncingSurface message={message} /> : null}
    </AnnouncementProvider>
  );
}

function politeRegion(): Element | null {
  return document.querySelector('[data-shell-announcement="true"]');
}

describe("useShellAnnouncementOnChange", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces a message change after the quiet period", () => {
    const view = render(<ProviderWithSurface message={null} />);
    view.rerender(<ProviderWithSurface message="Selection read." />);
    expect(politeRegion()).toHaveTextContent("");

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("Selection read.");
  });

  it("cancels a pending polite message when its message becomes null", () => {
    const view = render(<ProviderWithSurface message={null} />);
    view.rerender(<ProviderWithSurface message="Selection read: 12 words selected" />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(politeRegion()).toHaveTextContent("");

    view.rerender(<ProviderWithSurface message={null} />);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("");
  });

  it("does not cancel another surface's pending announcement", () => {
    function TwoSurfaces({ a, b }: { a: string | null; b: string | null }) {
      return (
        <AnnouncementProvider>
          <AnnouncingSurface message={a} />
          <AnnouncingSurface message={b} />
        </AnnouncementProvider>
      );
    }

    const view = render(<TwoSurfaces a={null} b={null} />);
    view.rerender(<TwoSurfaces a="First surface" b={null} />);
    view.rerender(<TwoSurfaces a="First surface" b="Second surface" />);
    view.rerender(<TwoSurfaces a={null} b="Second surface" />);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("Second surface");
  });

  it("cancels a pending message when the surface unmounts", () => {
    const view = render(<ProviderWithSurface message={null} />);
    view.rerender(<ProviderWithSurface message="Profile saved." />);
    act(() => {
      vi.advanceTimersByTime(100);
    });

    view.rerender(<ProviderWithSurface message="Profile saved." mounted={false} />);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("");
  });

  it("cancels a pending event-driven announcement when the surface unmounts", () => {
    const captured: { announce?: (message: string) => void } = {};
    function AnnouncerSurface(): null {
      captured.announce = useShellAnnouncer();
      return null;
    }
    function Host({ mounted }: { mounted: boolean }) {
      return <AnnouncementProvider>{mounted ? <AnnouncerSurface /> : null}</AnnouncementProvider>;
    }

    const view = render(<Host mounted />);
    act(() => {
      captured.announce?.("Profile saved.");
      vi.advanceTimersByTime(100);
    });
    view.rerender(<Host mounted={false} />);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("");
  });

  it("ignores a late event-driven announcement after unmount", () => {
    const captured: { announce?: (message: string) => void } = {};
    function AnnouncerSurface(): null {
      captured.announce = useShellAnnouncer();
      return null;
    }
    function Host({ mounted }: { mounted: boolean }) {
      return <AnnouncementProvider>{mounted ? <AnnouncerSurface /> : null}</AnnouncementProvider>;
    }

    const view = render(<Host mounted />);
    const lateAnnounce = captured.announce;
    view.rerender(<Host mounted={false} />);
    act(() => {
      lateAnnounce?.("Stale after unmount.");
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("");
  });

  it("keeps a pending surface announcement across an unchanged rerender", () => {
    const view = render(<ProviderWithSurface message={null} />);
    view.rerender(<ProviderWithSurface message="Profile saved." />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    view.rerender(<ProviderWithSurface message="Profile saved." />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(politeRegion()).toHaveTextContent("Profile saved.");
  });

  it("keeps the announcer callback stable when the controller identity changes", () => {
    const captured: { announce?: (message: string) => void } = {};
    function AnnouncerSurface(): null {
      captured.announce = useShellAnnouncer();
      return null;
    }
    function Host() {
      return (
        <AnnouncementProvider>
          <AnnouncerSurface />
        </AnnouncementProvider>
      );
    }

    const view = render(<Host />);
    const firstAnnounce = captured.announce;
    act(() => {
      captured.announce?.("First.");
      vi.advanceTimersByTime(400);
    });
    expect(politeRegion()).toHaveTextContent("First.");

    view.rerender(<Host />);
    expect(captured.announce).toBe(firstAnnounce);

    act(() => {
      captured.announce?.("Second.");
      vi.advanceTimersByTime(100);
    });
    view.rerender(<Host />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(politeRegion()).toHaveTextContent("Second.");
  });
});
