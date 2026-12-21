import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ResolutionBar from "../../../src/taskpane/workspace/components/ResolutionBar";
import { makeResolution, sampleResolutions } from "../../fixtures/reviewItems";

describe("ResolutionBar", () => {
  it("renders the resolutions in presenter order with the primary first", async () => {
    const resolutions = sampleResolutions();
    const onSelect = vi.fn();
    render(<ResolutionBar itemKey="item-1" resolutions={resolutions} onSelect={onSelect} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Fix",
      "Go to",
      "Acknowledge and skip",
      "Not an issue",
      "Next",
    ]);

    await userEvent.click(buttons[1] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith(resolutions[1]);
  });

  it("states a disabled reason as visible text linked to the control", async () => {
    const disabled = makeResolution("go", "edit", {
      enabled: false,
      disabledReason: "Word cannot move the caret to this passage.",
    });
    const onSelect = vi.fn();
    render(
      <ResolutionBar
        itemKey="item-1"
        resolutions={[makeResolution("fix", "apply"), disabled]}
        onSelect={onSelect}
      />,
    );

    const button = screen.getByRole("button", { name: "Go to" });
    const reason = screen.getByText("Word cannot move the caret to this passage.");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", reason.id);
    expect(button).not.toHaveAttribute("title");
    await userEvent.click(button);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("describes enabled options with their outcome text", () => {
    const enabled = makeResolution("fix", "apply", {
      description: "Change both uses to the same form.",
    });
    render(<ResolutionBar itemKey="item-1" resolutions={[enabled]} onSelect={vi.fn()} />);

    const button = screen.getByRole("button", { name: "Fix" });
    const description = screen.getByText("Change both uses to the same form.");
    expect(button).toHaveAttribute("aria-describedby", description.id);
    expect(button).toBeEnabled();
  });
});
