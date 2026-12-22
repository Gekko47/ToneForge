import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StyleDocumentSummary from "../../../src/taskpane/workspace/components/StyleDocumentSummary";
import type { StyleSummaryRow } from "../../../src/taskpane/workspace/presenters/styleGroupSummary";

function row(overrides: Partial<StyleSummaryRow> = {}): StyleSummaryRow {
  return {
    groupKey: "typography:double-quotes",
    label: "Double quotation marks",
    status: "mixed",
    statusLabel: "Mixed",
    documentSummary: "The document uses Straight: 2 of 3, 67%.",
    profileSummary: "Your profile expects Straight.",
    consistent: false,
    ...overrides,
  };
}

describe("StyleDocumentSummary", () => {
  it("renders each variant group with document, profile and status in words", () => {
    render(
      <StyleDocumentSummary
        rows={[
          row(),
          row({
            groupKey: "numbers:date",
            label: "Date shape",
            status: "profile_conflict",
            statusLabel: "Conflicts with profile",
            documentSummary: "The document uses Day first: 2 of 3, 67%.",
            profileSummary: "Your profile expects ISO date (2026-12-25).",
          }),
        ]}
        onSelect={vi.fn()}
      />,
    );

    const region = screen.getByRole("region", { name: "Document style summary" });
    expect(region).toBeInTheDocument();
    expect(screen.getByText("Document style")).toBeInTheDocument();
    expect(screen.getByText("Double quotation marks")).toBeInTheDocument();
    expect(screen.getByText("The document uses Straight: 2 of 3, 67%.")).toBeInTheDocument();
    expect(screen.getByText("Your profile expects Straight.")).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("Conflicts with profile")).toBeInTheDocument();
  });

  it("sorts non-consistent rows before consistent ones and opens the selected card", async () => {
    const onSelect = vi.fn();
    render(
      <StyleDocumentSummary
        rows={[
          row({
            groupKey: "consistent-group",
            label: "Consistent group",
            status: "consistent",
            statusLabel: "Consistent",
            consistent: true,
          }),
          row({ groupKey: "mixed-group", label: "Mixed group" }),
        ]}
        onSelect={onSelect}
      />,
    );

    const list = screen.getByRole("list");
    const items = Array.from(list.querySelectorAll("li")).map((entry) => entry.textContent ?? "");
    expect(items[0]).toContain("Mixed group");
    expect(items[1]).toContain("Consistent group");

    expect(screen.queryByRole("button", { name: /Consistent group/ })).toBeNull();
    const mixedButton = screen.getByRole("button", { name: /Mixed group/ });
    await userEvent.click(mixedButton);
    expect(onSelect).toHaveBeenCalledWith("mixed-group");
    expect(mixedButton).toHaveAttribute("aria-pressed", "false");
  });

  it("is keyboard reachable and marks the selected row", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <StyleDocumentSummary
        rows={[row({ groupKey: "mixed-group", label: "Mixed group" })]}
        selectedKey="mixed-group"
        onSelect={onSelect}
      />,
    );
    const button = screen.getByRole("button", { name: /Mixed group/ });
    expect(button).toHaveAttribute("aria-pressed", "true");
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("mixed-group");
  });

  it("renders every status label and no rule identifiers", () => {
    render(
      <StyleDocumentSummary
        rows={[
          row({
            groupKey: "a",
            label: "A",
            status: "consistent",
            statusLabel: "Consistent",
            consistent: true,
          }),
          row({ groupKey: "b", label: "B", status: "mixed", statusLabel: "Mixed" }),
          row({
            groupKey: "c",
            label: "C",
            status: "profile_conflict",
            statusLabel: "Conflicts with profile",
          }),
          row({
            groupKey: "d",
            label: "D",
            status: "no_dominant",
            statusLabel: "No dominant style",
          }),
        ]}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText("Consistent")).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("Conflicts with profile")).toBeInTheDocument();
    expect(screen.getByText("No dominant style")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(
      /typography:double-quotes|numbers:date|language\/variant/,
    );
  });

  it("renders nothing when there are no groups", () => {
    const { container } = render(<StyleDocumentSummary rows={[]} onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("offers update_profile from a summary row and explains an unavailable preference", async () => {
    const onUpdateProfile = vi.fn();
    const user = userEvent.setup();
    render(
      <StyleDocumentSummary
        rows={[
          row({
            groupKey: "mixed-group",
            label: "Mixed group",
            updateProfile: { available: true },
          }),
          row({
            groupKey: "unavailable-group",
            label: "Unavailable group",
            updateProfile: {
              available: false,
              unavailableReason: "The profile cannot express this preference yet",
            },
          }),
        ]}
        onSelect={vi.fn()}
        onUpdateProfile={onUpdateProfile}
      />,
    );
    const updateButtons = screen.getAllByRole("button", {
      name: "Update your profile to match the document",
    });
    expect(updateButtons).toHaveLength(2);
    expect(updateButtons[0]).toBeEnabled();
    expect(updateButtons[1]).toBeDisabled();
    expect(screen.getByText("The profile cannot express this preference yet")).toBeInTheDocument();
    await user.click(updateButtons[0]!);
    expect(onUpdateProfile).toHaveBeenCalledWith("mixed-group");
  });

  it("disables update_profile with the view reason when no profile callback is wired", () => {
    render(
      <StyleDocumentSummary
        rows={[
          row({
            groupKey: "mixed-group",
            label: "Mixed group",
            updateProfile: { available: true },
          }),
        ]}
        onSelect={vi.fn()}
      />,
    );
    const update = screen.getByRole("button", {
      name: "Update your profile to match the document",
    });
    expect(update).toBeDisabled();
    expect(
      screen.getByText("Updating your profile is not available in this view."),
    ).toBeInTheDocument();
  });
});
