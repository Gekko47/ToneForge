import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Section } from "../../../../src/taskpane/shell/Section";

describe("Section", () => {
  it("heads the section with an h2, one level below the page heading", () => {
    render(<Section title="Scope">Body</Section>);
    expect(screen.getByRole("heading", { level: 2, name: "Scope" })).toBeTruthy();
    expect(screen.getByText("Body")).toBeTruthy();
  });

  it("omits the header row entirely when it has nothing to put in it", () => {
    const { container } = render(<Section>Body</Section>);
    expect(container.querySelector("h2")).toBeNull();
    expect(screen.getByText("Body")).toBeTruthy();
  });

  it("carries a state aside without implying that reading it acts", () => {
    render(
      <Section title="Scope" aside={<span>Partly checked</span>}>
        Body
      </Section>,
    );
    expect(screen.getByText("Partly checked")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws a header row for an aside that is the only thing in it", () => {
    const { container } = render(<Section aside={<span>Ready</span>}>Body</Section>);
    expect(container.querySelector("h2")).toBeNull();
    expect(screen.getByText("Ready")).toBeTruthy();
  });

  it("draws no rule unless asked, so the first section does not open with a stray line", () => {
    const { container } = render(<Section title="Scope">Body</Section>);
    expect(container.querySelector('[role="separator"]')).toBeNull();
  });

  it("draws one rule when a section follows another", () => {
    const { container } = render(
      <Section title="Scope" divider>
        Body
      </Section>,
    );
    expect(container.querySelectorAll('[role="separator"]')).toHaveLength(1);
  });
});
