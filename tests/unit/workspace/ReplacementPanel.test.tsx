import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ReplacementPanel, {
  type ReplacementCheckView,
} from "../../../src/taskpane/workspace/components/ReplacementPanel";

function panel(check: Partial<ReplacementCheckView>, apply = vi.fn()) {
  apply.mockResolvedValue({ applied: true, refusal: null });
  const onClose = vi.fn();
  render(
    <ReplacementPanel
      original="It was late."
      onCheck={() => ({ movement: "closer", blocked: null, warnings: [], ...check })}
      onApply={apply}
      onClose={onClose}
    />,
  );
  const type = () =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "It may be late." } });
  const applyButton = () => screen.getByRole("button", { name: "Apply my replacement" });
  return { apply, onClose, type, applyButton };
}

describe("ReplacementPanel", () => {
  it("offers no suggestion and nothing to apply until the wording changes", () => {
    const { applyButton } = panel({});
    expect(applyButton()).toBeDisabled();
    expect(screen.queryByRole("button", { name: /suggest/i })).not.toBeInTheDocument();
  });

  it("blocks a hard failure and shows the sentence", async () => {
    const { apply, type, applyButton } = panel({ blocked: "This changes a date." });
    type();
    await userEvent.click(applyButton());
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByText("This changes a date.")).toBeInTheDocument();
    expect(applyButton()).toBeDisabled();
  });

  it("asks for a tick on a soft warning, then applies", async () => {
    const { apply, onClose, type, applyButton } = panel({ warnings: ["“not” was removed."] });
    type();
    await userEvent.click(applyButton());
    expect(apply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(applyButton());
    expect(apply).toHaveBeenCalledWith("It may be late.");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows an adapter refusal as written", async () => {
    const apply = vi.fn();
    const { type, applyButton, onClose } = panel({}, apply);
    apply.mockResolvedValue({ applied: false, refusal: "That paragraph is protected." });
    type();
    await userEvent.click(applyButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("That paragraph is protected.");
    expect(onClose).not.toHaveBeenCalled();
  });
});
