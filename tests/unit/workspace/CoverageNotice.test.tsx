import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import CoverageNotice from "../../../src/taskpane/workspace/components/CoverageNotice";

describe("CoverageNotice", () => {
  it("states what was examined and the counts in plain words", () => {
    render(
      <CoverageNotice
        examined={120}
        total={140}
        counts={{ sampled: 5, failed: 2, skipped: 1, excluded: 4, unknownPurpose: 3 }}
      />,
    );

    expect(screen.getByRole("region", { name: "Coverage" })).toBeInTheDocument();
    expect(screen.getByText("Coverage")).toBeInTheDocument();
    expect(screen.getByText("Examined 120 of 140 parts.")).toBeInTheDocument();
    expect(screen.getByText("5 sampled")).toBeInTheDocument();
    expect(screen.getByText("2 failed")).toBeInTheDocument();
    expect(screen.getByText("1 skipped")).toBeInTheDocument();
    expect(screen.getByText("4 excluded")).toBeInTheDocument();
    expect(screen.getByText("3 unknown purpose")).toBeInTheDocument();
    expect(screen.queryByText("Everything in scope was examined.")).toBeNull();
  });

  it("says everything was examined when no gap count is positive", () => {
    render(
      <CoverageNotice
        examined={10}
        total={10}
        counts={{ sampled: 0, failed: 0, skipped: 0, excluded: 0, unknownPurpose: 0 }}
      />,
    );

    expect(screen.getByText("Everything in scope was examined.")).toBeInTheDocument();
    expect(screen.queryByText(/0 failed/)).toBeNull();
  });

  it("works when no counts are supplied", () => {
    render(<CoverageNotice examined={0} total={0} />);
    expect(screen.getByText("Examined 0 of 0 parts.")).toBeInTheDocument();
    expect(screen.getByText("Everything in scope was examined.")).toBeInTheDocument();
  });

  it("never calls an unread document examined", () => {
    render(<CoverageNotice examined={0} total={12} />);
    expect(screen.getByText("Examined 0 of 12 parts.")).toBeInTheDocument();
    expect(screen.queryByText("Everything in scope was examined.")).toBeNull();
  });
});
