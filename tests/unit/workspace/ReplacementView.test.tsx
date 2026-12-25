/**
 * Findings UX §10: blocked wording cannot be applied, a possible change needs a
 * tick, and a suggestion is asked for only from this view, after a confirmation.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReplacementView, {
  CHECK_DELAY_MS,
  type ReplacementViewProps,
} from "../../../src/taskpane/workspace/components/ReplacementView";

const onApply = vi.fn(async () => ({ applied: true, refusal: null }));
const request = vi.fn(async () => ({ text: null, message: null }));

function show(overrides: Partial<ReplacementViewProps> = {}): void {
  render(
    <ReplacementView
      original="We will deliver by March."
      onCheck={() => ({ blocked: null, warnings: [] })}
      onApply={onApply}
      onClose={vi.fn()}
      {...overrides}
    />,
  );
}

function type(text: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Replacement wording" }), {
    target: { value: text },
  });
  act(() => {
    vi.advanceTimersByTime(CHECK_DELAY_MS);
  });
}

const applyButton = (): HTMLElement => screen.getByRole("button", { name: "Apply my replacement" });

describe("ReplacementView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    onApply.mockClear();
    request.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("cannot apply blocked wording, and says why beside the button", () => {
    show({ onCheck: () => ({ blocked: "A date changes.", warnings: [] }) });
    type("We will deliver by April.");

    expect(applyButton()).toBeDisabled();
    expect(applyButton()).toHaveAccessibleDescription("A date changes.");
    fireEvent.click(applyButton());
    expect(onApply).not.toHaveBeenCalled();
  });

  it("asks for a tick before applying a possible change", () => {
    show({ onCheck: () => ({ blocked: null, warnings: ["A name may change."] }) });
    type("We will deliver it by March.");

    expect(applyButton()).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(applyButton()).toBeEnabled();
  });

  it("sends nothing until the confirmation is pressed", () => {
    show({ suggestion: { provider: "OpenRouter", allowed: true, onAllow: vi.fn(), request } });

    fireEvent.click(screen.getByRole("button", { name: "Ask for a suggested rewrite" }));

    expect(request).not.toHaveBeenCalled();
    expect(
      screen.getByText("Send this paragraph (about 5 words) to OpenRouter?"),
    ).toBeInTheDocument();
  });

  it("offers Allow instead of Send while rewriting is not allowed", () => {
    show({ suggestion: { provider: "OpenRouter", allowed: false, onAllow: vi.fn(), request } });

    fireEvent.click(screen.getByRole("button", { name: "Ask for a suggested rewrite" }));

    expect(screen.queryByRole("button", { name: "Send and ask" })).toBeNull();
    expect(screen.getByRole("button", { name: "Allow" })).toBeInTheDocument();
  });

  it("restores what was typed while the suggestion was on its way", async () => {
    let answer = (_text: string): void => undefined;
    const slow = (): Promise<{ text: string; message: null }> =>
      new Promise((resolve) => (answer = (text) => resolve({ text, message: null })));
    show({
      suggestion: { provider: "OpenRouter", allowed: true, onAllow: vi.fn(), request: slow },
    });

    type("We will deliver in March.");
    fireEvent.click(screen.getByRole("button", { name: "Ask for a suggested rewrite" }));
    fireEvent.click(screen.getByRole("button", { name: "Send and ask" }));
    type("We will deliver early in March.");
    await act(async () => answer("Delivery is due in March."));
    fireEvent.click(screen.getByRole("button", { name: "Restore my text" }));

    expect(screen.getByRole("textbox", { name: "Replacement wording" })).toHaveValue(
      "We will deliver early in March.",
    );
  });

  it("offers no Apply while tracked editing is off", () => {
    show({ trackedOff: { onTurnOn: vi.fn() } });

    expect(screen.queryByRole("button", { name: "Apply my replacement" })).toBeNull();
    expect(screen.getByRole("button", { name: "Turn on tracked editing" })).toBeInTheDocument();
  });
});
