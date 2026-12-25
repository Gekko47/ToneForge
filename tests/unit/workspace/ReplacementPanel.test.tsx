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
    expect(apply).toHaveBeenCalledWith("It may be late.", false);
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

describe("ReplacementPanel suggestions", () => {
  function suggest(allowed: boolean, text: string | null = "It may be late.") {
    const onAllow = vi.fn();
    const request = vi.fn(async () => ({ text, message: text === null ? "No suggestion." : null }));
    const apply = vi.fn(async () => ({ applied: true, refusal: null }));
    render(
      <ReplacementPanel
        original="It was late."
        onCheck={() => ({ movement: "closer", blocked: null, warnings: [] })}
        onApply={apply}
        onClose={vi.fn()}
        suggestion={{ provider: "openrouter", allowed, onAllow, request }}
      />,
    );
    return { onAllow, request, apply };
  }
  const ask = () => screen.getByRole("button", { name: "Ask for a suggested rewrite" });

  it("states the send and asks nothing until Allowed and pressed", async () => {
    const { onAllow, request } = suggest(false);
    expect(screen.getByText(/≈3 words\) to openrouter/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /suggested rewrite/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: "Allow" }));
    expect(onAllow).toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it("puts the suggestion in the box, restores, and applies it as model wording", async () => {
    const { apply } = suggest(true);
    await userEvent.click(ask());
    expect(screen.getByRole("textbox")).toHaveValue("It may be late.");
    await userEvent.click(screen.getByRole("button", { name: "Apply my replacement" }));
    expect(apply).toHaveBeenCalledWith("It may be late.", true);
  });

  it("restores the author's text", async () => {
    suggest(true);
    await userEvent.click(ask());
    await userEvent.click(screen.getByRole("button", { name: "Restore my text" }));
    expect(screen.getByRole("textbox")).toHaveValue("It was late.");
  });

  it("leaves the text alone when there is no usable suggestion", async () => {
    suggest(true, null);
    await userEvent.click(ask());
    expect(screen.getByRole("textbox")).toHaveValue("It was late.");
    expect(screen.getByText("No suggestion.")).toBeInTheDocument();
  });
});

describe("ReplacementPanel when applying fails", () => {
  it("shows the error instead of failing silently", async () => {
    const apply = vi.fn();
    const { type, applyButton, onClose } = panel({}, apply);
    apply.mockRejectedValue(new Error("Word could not read the document."));
    type();
    await userEvent.click(applyButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Word could not read");
    expect(onClose).not.toHaveBeenCalled();
  });
});
