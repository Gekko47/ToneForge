/**
 * Findings UX §7: only forty rows are mounted (R6), and a page render that
 * changes nothing a row shows renders no row (R5).
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type * as ReviewRowModule from "../../../src/taskpane/workspace/components/ReviewRow";

const counter = vi.hoisted(() => ({ rows: 0 }));

vi.mock("../../../src/taskpane/workspace/components/ReviewRow", async (importOriginal) => {
  const actual = await importOriginal<typeof ReviewRowModule>();
  const memo = actual.default as unknown as {
    type: (props: Record<string, unknown>) => React.ReactNode;
  };
  return {
    ...actual,
    default: React.memo((props: Record<string, unknown>) => {
      counter.rows += 1;
      return memo.type(props);
    }),
  };
});

import ReviewList from "../../../src/taskpane/workspace/components/ReviewList";
import { sampleReviewItem } from "../../fixtures/reviewItems";

const many = Array.from({ length: 500 }, (_unused, index) =>
  sampleReviewItem({ key: `item-${index}`, headline: `Finding ${index}` }),
);
const noop = (): void => undefined;

function list(items = many): React.ReactElement {
  return (
    <ReviewList
      items={items}
      statuses={{}}
      nameLens
      quickFixes
      onOpen={noop}
      onQuickFix={noop}
      onReopen={noop}
    />
  );
}

describe("the findings list", () => {
  it("mounts forty of five hundred rows, and forty more on request", () => {
    render(list());
    expect(document.querySelectorAll("[data-row]")).toHaveLength(40);

    fireEvent.click(screen.getByRole("button", { name: "Show 40 more" }));
    expect(document.querySelectorAll("[data-row]")).toHaveLength(80);
  });

  it("renders no row again when nothing a row shows has changed", () => {
    const view = render(list());
    const before = counter.rows;
    view.rerender(list([...many]));

    expect(counter.rows).toBe(before);
  });
});
