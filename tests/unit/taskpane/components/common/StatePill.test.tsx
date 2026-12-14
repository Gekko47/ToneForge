import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  StatePill,
  StepFlow,
  type Stage,
} from "../../../../../src/taskpane/components/common/StatePill";

const STAGES: readonly Stage[] = [
  { id: "create", label: "Create", state: "done" },
  { id: "draft", label: "Draft", state: "current" },
  { id: "review", label: "Review", state: "upcoming" },
  { id: "publish", label: "Publish", state: "blocked" },
];

describe("StatePill", () => {
  it("renders a state with nowhere to go as a badge, not a button", () => {
    render(
      <StatePill
        value="Probed"
        tone="success"
        meaning="The host answered the capability check."
        impact="Nothing to do."
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Probed")).toBeTruthy();
  });

  it("exposes value, meaning, and impact without hover and reaches the detail by keyboard", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <StatePill
        value="Probed"
        tone="success"
        meaning="The host answered the capability check."
        impact="Nothing to do."
      />,
    );
    const trigger = container.querySelector<HTMLElement>('[tabindex="0"]');
    expect(trigger).not.toBeNull();
    // A generic span cannot be named (ARIA 1.2), so the focusable wrapper has a
    // namable role and an accessible name carrying value and meaning, while the
    // detail remains real DOM text.
    expect(trigger).toHaveAttribute("role", "note");
    expect(trigger).toHaveTextContent("Probed");
    expect(trigger).toHaveAccessibleName("Probed: The host answered the capability check.");
    expect(
      screen.getByRole("note", { name: "Probed: The host answered the capability check." }),
    ).toBe(trigger);
    const describedBy = trigger?.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const detail = document.getElementById(describedBy ?? "");
    expect(detail).not.toBeNull();
    expect(detail).toHaveClass("sr-only");
    expect(detail).toHaveTextContent("The host answered the capability check.");
    expect(detail).toHaveTextContent("Nothing to do.");
    // No hover has happened: the detail is linked and focusable, and tab
    // reaches it rather than leaving it reachable only by pointer hover.
    await user.tab();
    expect(document.activeElement).toBe(trigger);
    expect(trigger).toHaveAccessibleDescription(
      "The host answered the capability check. Nothing to do.",
    );
  });

  it("treats a destination with no handler as a state, not a control", () => {
    render(
      <StatePill
        value="Probed"
        tone="success"
        meaning="The host answered the capability check."
        impact="Nothing to do."
        destination="general-settings"
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("names the pill for a reader, so the tooltip is never the only carrier", () => {
    render(
      <StatePill
        value="Probed"
        tone="success"
        meaning="The host answered the capability check."
        impact="Re-probe after a Word update."
        destination="general-settings"
        onNavigate={vi.fn()}
      />,
    );
    const pill = screen.getByRole("button", {
      name: "Probed: The host answered the capability check.",
    });
    expect(pill.getAttribute("aria-label")).toBe("Probed: The host answered the capability check.");
  });

  it("carries what follows from the state as the pill's own description", async () => {
    const user = userEvent.setup();
    render(
      <StatePill
        value="Probed"
        tone="warning"
        meaning="The host answered the capability check."
        impact="Re-probe after a Word update."
        destination="general-settings"
        onNavigate={vi.fn()}
      />,
    );
    const pill = screen.getByRole("button");
    await user.hover(pill);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.textContent).toContain("Re-probe after a Word update.");
    /*
     * Fluent renders the tooltip eagerly and hides it, so "absent until
     * hovered" is not the guarantee. The guarantee is that the impact is the
     * pill's accessible *description* rather than a floating aside a reader
     * has to discover: `relationship="description"` is what wires the two.
     */
    expect(pill.getAttribute("aria-describedby")).toBe(tooltip.id);
  });

  it("navigates to the location it names", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <StatePill
        value="Unbound"
        tone="danger"
        meaning="No provider is bound to this role."
        impact="Bind a provider before review."
        destination="llm-settings"
        onNavigate={onNavigate}
      />,
    );
    await user.click(screen.getByRole("button"));
    expect(onNavigate).toHaveBeenCalledWith("llm-settings");
  });
});

describe("StepFlow", () => {
  it("marks exactly one stage as the current step", () => {
    const { container } = render(<StepFlow stages={STAGES}>Body</StepFlow>);
    expect(container.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(container.querySelector('[aria-current="step"]')?.textContent).toBe("Draft");
  });

  it("carries each stage's state, so the marker colour is never the only signal", () => {
    const { container } = render(<StepFlow stages={STAGES}>Body</StepFlow>);
    const states = Array.from(container.querySelectorAll("[data-stage-state]")).map((marker) =>
      marker.getAttribute("data-stage-state"),
    );
    expect(states).toEqual(["done", "current", "upcoming", "blocked"]);
  });

  it("says where the current stage sits, for a reader who cannot see the markers", () => {
    render(<StepFlow stages={STAGES}>Body</StepFlow>);
    expect(screen.getByText("Step 2 of 4: Draft")).toBeTruthy();
  });

  it("renders stages as controls only when choosing one does something", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <StepFlow stages={STAGES} onSelect={onSelect}>
        Body
      </StepFlow>,
    );
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(onSelect).toHaveBeenCalledWith("create");

    rerender(<StepFlow stages={STAGES}>Body</StepFlow>);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders its workspace below the rail", () => {
    const { container } = render(
      <StepFlow stages={STAGES}>
        <p>Workspace</p>
      </StepFlow>,
    );
    const nav = container.querySelector("nav");
    const workspace = screen.getByText("Workspace");
    expect(nav).toBeTruthy();
    expect(nav?.contains(workspace)).toBe(false);
  });
});
