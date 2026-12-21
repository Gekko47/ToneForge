import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StyleVariantSettings, {
  type VariantSettingDescriptor,
} from "../../../src/taskpane/components/StyleVariantSettings";
import type { StyleProfileVariants } from "../../../src/core/domain/StyleProfileVariants";

const TOGGLE: VariantSettingDescriptor = {
  id: "demo.enabled",
  section: "demo",
  field: "enabled",
  label: "Demo flag",
  help: "Turns the demo flag on.",
  control: "toggle",
  defaultValue: false,
};

const SELECT: VariantSettingDescriptor = {
  id: "demo.mode",
  section: "demo",
  field: "mode",
  label: "Demo mode",
  help: "Choose the demo mode.",
  control: "select",
  defaultValue: "unspecified",
  options: [
    { value: "unspecified", label: "Unspecified" },
    { value: "strict", label: "Strict" },
  ],
};

function Harness({
  descriptors,
  onChange,
}: {
  descriptors: readonly VariantSettingDescriptor[];
  onChange?: (value: StyleProfileVariants | undefined) => void;
}): React.ReactNode {
  const [value, setValue] = React.useState<StyleProfileVariants | undefined>(undefined);
  return (
    <>
      <StyleVariantSettings
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
        descriptors={descriptors}
      />
      <output data-testid="variant-value">{JSON.stringify(value ?? null)}</output>
    </>
  );
}

describe("StyleVariantSettings", () => {
  it("renders nothing until a family registers a descriptor", () => {
    const { container } = render(<StyleVariantSettings value={undefined} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders descriptor labels and help text", () => {
    render(<Harness descriptors={[TOGGLE, SELECT]} />);
    expect(screen.getByRole("heading", { name: "Variants" })).toBeInTheDocument();
    expect(screen.getByText("Turns the demo flag on.")).toBeInTheDocument();
    expect(screen.getByText("Choose the demo mode.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Demo flag" })).not.toBeChecked();
  });

  it("writes a non-default toggle and removes the field when it returns to default", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Harness descriptors={[TOGGLE]} onChange={onChange} />);
    const toggle = screen.getByRole("switch", { name: "Demo flag" });

    await user.click(toggle);
    expect(container.querySelector('[data-testid="variant-value"]')).toHaveTextContent(
      '{"demo":{"enabled":true}}',
    );
    expect(onChange).toHaveBeenLastCalledWith({ demo: { enabled: true } });

    await user.click(toggle);
    expect(container.querySelector('[data-testid="variant-value"]')).toHaveTextContent("null");
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it("writes a selected option and removes the field when reset", async () => {
    const { container } = render(<Harness descriptors={[SELECT]} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Demo mode" }));
    fireEvent.click(await screen.findByRole("option", { name: "Strict" }));
    expect(container.querySelector('[data-testid="variant-value"]')).toHaveTextContent(
      '{"demo":{"mode":"strict"}}',
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Demo mode" }));
    fireEvent.click(await screen.findByRole("option", { name: "Unspecified" }));
    expect(container.querySelector('[data-testid="variant-value"]')).toHaveTextContent("null");
  });
});
