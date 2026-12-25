// @vitest-environment jsdom
/** The sheet footer's rules (findings UX §3.2, §5.4, §5.8, §10). */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import DecisionFooter from "../../../src/taskpane/workspace/components/DecisionFooter";
import { makeResolution } from "../../fixtures/reviewItems";

afterEach(cleanup);

const fix = makeResolution("fix", "apply", {
  label: "Change 14 occurrences to use -ise throughout",
  shortLabel: "Change 14 to -ise",
});
const skip = makeResolution("skip", "acknowledge", { placement: "quiet" });

describe("DecisionFooter", () => {
  it("names the change on the button and describes it with the long label", async () => {
    const onSelect = vi.fn();
    render(<DecisionFooter resolutions={[fix, skip]} onSelect={onSelect} />);
    const button = screen.getByRole("button", { name: "Change 14 to -ise" });
    expect(button).toHaveAccessibleDescription(fix.label);
    await userEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith(fix);
  });

  it("offers no write while tracked editing is off, only to turn it on", async () => {
    const onSelect = vi.fn();
    const onTurnOn = vi.fn();
    render(
      <DecisionFooter resolutions={[fix, skip]} onSelect={onSelect} trackedOff={{ onTurnOn }} />,
    );
    expect(screen.queryByRole("button", { name: "Change 14 to -ise" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Turn on/ }));
    expect(onTurnOn).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: skip.label })).toBeEnabled();
  });

  it("has no filled button until a form is chosen", () => {
    const forms = ["a", "b"].map((id) => makeResolution(id, "apply", { choice: true, label: id }));
    const { rerender } = render(
      <DecisionFooter resolutions={[...forms, skip]} onSelect={vi.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "b" })).toBeNull();
    rerender(
      <DecisionFooter resolutions={[...forms, skip]} selected={forms[1]} onSelect={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "b" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "a" })).toBeNull();
  });

  it("links every disabled button to a visible reason", () => {
    const blocked = makeResolution("go", "edit", {
      enabled: false,
      disabledReason: "Word cannot move the caret to this passage.",
    });
    render(<DecisionFooter resolutions={[blocked]} onSelect={vi.fn()} />);
    expect(screen.getByRole("button", { name: blocked.label })).toHaveAccessibleDescription(
      "Word cannot move the caret to this passage.",
    );
  });
});
