import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AppHeader from "../../../../src/taskpane/shell/AppHeader";
import { PaneHeader } from "../../../../src/taskpane/shell";

describe("AppHeader", () => {
  it("opens a responsive navigation panel and marks the active destination", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <AppHeader
        activePage="review"
        onNavigate={onNavigate}
        paneHeader={<PaneHeader title="Style" />}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Open navigation" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Style")).toBeInTheDocument();

    await user.click(trigger);
    const navigation = screen.getByRole("navigation", { name: "Task pane navigation" });
    expect(within(navigation).getByRole("button", { name: "Full review" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    await user.click(within(navigation).getByRole("button", { name: "Settings" }));
    expect(onNavigate).toHaveBeenCalledWith("llm-settings");
    await vi.waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  });

  it("closes on Escape and returns focus to the menu trigger", async () => {
    const user = userEvent.setup();
    render(<AppHeader activePage="review" onNavigate={vi.fn()} paneHeader={null} />);
    const trigger = screen.getByRole("button", { name: "Open navigation" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "ToneForge navigation" })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog", { name: "ToneForge navigation" })).not.toBeInTheDocument();
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it("traps keyboard focus in the open navigation dialog", async () => {
    const user = userEvent.setup();
    render(<AppHeader activePage="review" onNavigate={vi.fn()} paneHeader={null} />);
    const trigger = screen.getByRole("button", { name: "Open navigation" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "ToneForge navigation" });
    const closeButton = screen.getByRole("button", { name: "Close navigation" });
    expect(closeButton).toHaveFocus();

    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("returns focus to the menu trigger when navigation closes", async () => {
    const user = userEvent.setup();
    render(<AppHeader activePage="review" onNavigate={vi.fn()} paneHeader={null} />);
    const trigger = screen.getByRole("button", { name: "Open navigation" });
    await user.click(trigger);
    const closeButton = screen.getByRole("button", { name: "Close navigation" });
    fireEvent.click(closeButton);

    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  describe("the pane header slot", () => {
    it("renders the pane header content the caller supplies", () => {
      render(
        <AppHeader
          activePage="review"
          onNavigate={vi.fn()}
          paneHeader={
            <PaneHeader
              title="Deterministic Review"
              markers={[
                {
                  key: "profile",
                  label: "Style",
                  value: "Corporate editorial · r241",
                  tone: "neutral",
                },
                { key: "scan", label: "Last scan", value: "10/10/2026, 4:30:00 PM" },
              ]}
            />
          }
        />,
      );
      expect(screen.getByText("Deterministic Review")).toBeInTheDocument();
      expect(screen.getByText(/Corporate editorial/)).toBeInTheDocument();
      expect(screen.getByText(/Last scan/)).toBeInTheDocument();
    });

    it("renders no pane header when none is supplied", () => {
      render(<AppHeader activePage="review" onNavigate={vi.fn()} />);
      expect(screen.queryByText("Deterministic Review")).not.toBeInTheDocument();
    });
  });

  it("lists the four places and nothing else", async () => {
    render(<AppHeader activePage="semantic-style" onNavigate={vi.fn()} paneHeader={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const menu = screen.getByRole("navigation", { name: "Task pane navigation" });
    const entries = within(menu).getAllByRole("button");
    expect(entries.map((entry) => entry.textContent)).toEqual([
      "Full review",
      "Selection",
      "Profile",
      "Settings",
    ]);
    // A tab inside a place marks its place.
    expect(entries.filter((entry) => entry.hasAttribute("aria-current"))).toEqual([entries[2]]);
  });

  it("shows the tabs of Profile and Settings, and only there", async () => {
    const onNavigate = vi.fn();
    const { rerender } = render(<AppHeader activePage="profile" onNavigate={onNavigate} />);

    expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("value"))).toEqual([
      "profile",
      "semantic-style",
      "governance-policy",
    ]);
    await userEvent.click(screen.getByRole("tab", { name: "Protection" }));
    expect(onNavigate).toHaveBeenCalledWith("governance-policy");

    rerender(<AppHeader activePage="workspace" onNavigate={onNavigate} />);
    expect(screen.queryByRole("tab")).toBeNull();
  });
});
