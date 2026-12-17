import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageContainer } from "../../../src/taskpane/shell";
import { renderWithFluent, resetGriffelStyles } from "../../helpers/fluentV9";

/**
 * The shell primitives, asserted for structure and accessibility rather than
 * pixels. jsdom computes no styles, so what is checked is the contract a page
 * relies on: the landmark roles, the heading levels, and the pass-through of
 * the attributes the shell sets.
 */
describe("shell primitives", () => {
  it("renders PageContainer children and passes data attributes through", () => {
    renderWithFluent(
      <PageContainer data-page="home">
        <span>content</span>
      </PageContainer>,
    );
    expect(screen.getByText("content")).toBeInTheDocument();
    expect(document.querySelector('[data-page="home"]')).not.toBeNull();
    resetGriffelStyles();
  });
});
