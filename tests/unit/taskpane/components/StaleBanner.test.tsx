import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import StaleBanner from "../../../../src/taskpane/components/StaleBanner";

describe("StaleBanner", () => {
  it("does not claim the document changed when the host is what went away", () => {
    // The observer set `stale` for an Office outage, so this banner told the
    // user to re-scan a document that had not moved.
    render(<StaleBanner stale={false} hostUnavailable onRescan={vi.fn()} />);
    expect(screen.getByText("Word is unavailable")).toBeInTheDocument();
    expect(screen.getByText(/document has not changed/)).toBeInTheDocument();
    expect(screen.queryByText("Findings are stale")).not.toBeInTheDocument();
  });

  it("still reports genuine staleness, and leaves the scan time to the header", () => {
    render(<StaleBanner stale onRescan={vi.fn()} />);
    expect(screen.getByText("Findings are stale")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Re-scan now" })).toBeInTheDocument();
    expect(screen.queryByText(/Last scan/)).not.toBeInTheDocument();
  });

  it("renders nothing when findings are current", () => {
    const { container } = render(<StaleBanner stale={false} onRescan={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
