// @vitest-environment jsdom
/** The comparison a Substance card shows, the grouped tray and the explained list. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ExplainedDifferences from "../../../src/taskpane/workspace/components/ExplainedDifferences";
import ToFixTray from "../../../src/taskpane/workspace/components/ToFixTray";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";

afterEach(cleanup);

function item(key: string, title: string, collapsed: boolean): ReviewItem {
  return {
    key,
    engine: "substance",
    itemClass: "C2",
    priority: "medium",
    confidence: "high",
    headline: `Headline ${key}`,
    summary: "Check the source for each.",
    passages: [],
    resolutions: [
      { id: "skip", kind: "acknowledge", label: "Skip", description: "Skip it.", enabled: true },
    ],
    recheck: { mode: "local", run: () => Promise.resolve({ status: "open" }) },
    related: [],
    section: { title, collapsed },
    comparison: {
      banner: title,
      confidence: "This was found by direct comparison.",
      positions: [{ value: "40 days", count: "6 places", basis: "site records" }],
      alsoStated: "Also stated in 6 other places.",
      checks: [{ label: "Same period", result: "not_applicable" }],
    },
  };
}

const items = [item("p", "Possible conflicts", true), item("c", "Conflicts", false)];

function tray(expandedKey: string | null = null) {
  return render(
    <ToFixTray
      items={items}
      statuses={{}}
      onResolution={vi.fn()}
      onCopyLog={vi.fn()}
      expandedKey={expandedKey}
      onExpandedKeyChange={vi.fn()}
    />,
  );
}

describe("Substance findings in the tray", () => {
  it("lists conflicts first and keeps possible conflicts closed", () => {
    tray();
    expect(screen.getByRole("heading", { name: "Conflicts (1)" })).toBeTruthy();
    const toggle = screen.getByRole("button", { name: /Possible conflicts \(1\)/ });
    expect(screen.queryByText("Headline p")).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText("Headline p")).toBeTruthy();
  });

  it("shows the class, confidence, positions and what was checked", () => {
    tray("c");
    expect(screen.getByText("This was found by direct comparison.")).toBeTruthy();
    expect(screen.getByText("40 days: 6 places · cites site records")).toBeTruthy();
    expect(screen.getByText("Also stated in 6 other places.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /What was checked/ }));
    expect(screen.getByText("Same period: Not checked")).toBeTruthy();
  });

  it("lists differences that were explained, and nothing when there are none", () => {
    const side = { section: "1.2", excerpt: "Forty days." };
    render(
      <ExplainedDifferences
        entries={[{ reason: "Different periods.", left: side, right: side }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Checked and explained \(1\)/ }));
    expect(screen.getByText("Different periods.")).toBeTruthy();
    cleanup();
    expect(render(<ExplainedDifferences entries={[]} />).container.textContent).toBe("");
  });
});
