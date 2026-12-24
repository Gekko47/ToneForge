import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import WhyItDiffers from "../../../src/taskpane/workspace/components/WhyItDiffers";

describe("WhyItDiffers", () => {
  it("explains the difference and offers no control of its own", () => {
    render(
      <WhyItDiffers
        summary="This passage is firmer."
        whyItMatters="A reader may over-rely on it."
        passages={[
          { role: "this", label: "Opinion", excerpt: "It was late.", locator: {} },
          { role: "compared", label: "Analysis", excerpt: "It may be late.", locator: {} },
        ]}
      />,
    );
    expect(screen.getByText("This passage is firmer.")).toBeInTheDocument();
    expect(screen.getByText("It may be late.", { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /suggest/i })).not.toBeInTheDocument();
  });
});
