import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Breadcrumb } from "../../../src/taskpane/shell";
import { renderWithFluent, resetGriffelStyles } from "../../helpers/fluentV9";

/**
 * The breadcrumb control (ADR-0137).
 *
 * Its label is the parent's place, so the control
 * cannot say one page and navigate to another. These tests pin that derivation:
 * the visible name is "Back to <parent label>", and the root renders nothing.
 */
describe("Breadcrumb", () => {
  it("names the place it returns to, not the tab", () => {
    renderWithFluent(<Breadcrumb parent="semantic-style" onBack={() => undefined} />);
    expect(screen.getByRole("button", { name: "Back to Profile" })).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("renders nothing when there is no parent", () => {
    renderWithFluent(<Breadcrumb parent={null} onBack={() => undefined} />);
    expect(screen.queryByRole("button")).toBeNull();
    resetGriffelStyles();
  });

  it("is a breadcrumb landmark", () => {
    renderWithFluent(<Breadcrumb parent="workspace" onBack={() => undefined} />);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
    resetGriffelStyles();
  });
});
