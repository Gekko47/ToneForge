import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DiffCardList,
  DisclosurePanel,
  ErrorState,
  LoadingState,
  StatusBadge,
  StickyActionBar,
  STATUS_VOCABULARY,
  statusTone,
  useConfirmDialog,
  useToaster,
} from "../../../src/taskpane/components/common";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { renderWithFluent, resetGriffelStyles } from "../../helpers/fluentV9";

/**
 * The common primitives, asserted for structure and accessibility rather than
 * pixels. jsdom computes no styles, so what is checked is the contract a page
 * relies on: the roles, the labels, the one status vocabulary, and the two
 * promise-based interaction paths (confirm and toast).
 */
describe("common primitives", () => {
  it("maps every status in the vocabulary to a tone", () => {
    const tones = STATUS_VOCABULARY.map((status) => statusTone(status));
    expect(tones).toHaveLength(STATUS_VOCABULARY.length);
    expect(tones.every((tone) => ["neutral", "success", "warning", "danger"].includes(tone))).toBe(
      true,
    );
  });

  it("renders a StatusBadge with its label", () => {
    renderWithFluent(<StatusBadge status="Needs review" />);
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("announces an ErrorState as an alert with a recovery action", () => {
    renderWithFluent(
      <ErrorState
        title="Scan failed"
        message="The document could not be read."
        primaryRecoveryAction={<button type="button">Try again</button>}
        diagnosticId="TF-123"
      />,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Scan failed")).toBeInTheDocument();
    expect(screen.getByText("Diagnostic ID: TF-123")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("renders a LoadingState as visible busy text without a second live region", () => {
    renderWithFluent(<LoadingState label="Scanning the document…" />);
    const label = screen.getByText("Scanning the document…");
    expect(label.closest('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector("[aria-live]")).toBeNull();
    resetGriffelStyles();
  });

  it("renders a StickyActionBar with its summary and actions", () => {
    renderWithFluent(
      <StickyActionBar summary="3 changes ready">
        <button type="button">Apply</button>
      </StickyActionBar>,
    );
    expect(screen.getByText("3 changes ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("renders a DiffCardList as cards, not a table", () => {
    renderWithFluent(
      <DiffCardList
        caption="1 field change(s)"
        leftLabel="v1"
        rightLabel="v2"
        changes={[{ field: "Profile name", from: "Org", to: "Org v2" }]}
      />,
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Profile name" })).toBeInTheDocument();
    expect(screen.getByText("Org v2")).toBeInTheDocument();
    resetGriffelStyles();
  });

  describe("DisclosurePanel primitive", () => {
    it("renders uncontrolled with its title and body when defaultOpen", () => {
      renderWithFluent(
        <DisclosurePanel title="Diagnostics" defaultOpen>
          <span>detail</span>
        </DisclosurePanel>,
      );
      expect(screen.getByText("Diagnostics")).toBeInTheDocument();
      expect(screen.getByText("detail")).toBeInTheDocument();
      resetGriffelStyles();
    });

    it("unmounts collapsed children, so they are absent from the DOM", () => {
      renderWithFluent(
        <DisclosurePanel title="Collapsed">
          <span>hidden body</span>
        </DisclosurePanel>,
      );
      const button = screen.getByRole("button", { name: "Collapsed" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText("hidden body")).not.toBeInTheDocument();
      fireEvent.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("hidden body")).toBeInTheDocument();
      resetGriffelStyles();
    });

    it("supports controlled open/onToggle round-trip", () => {
      function ControlledHost(): React.ReactNode {
        const [open, setOpen] = React.useState(false);
        return (
          <DisclosurePanel title="Controlled" open={open} onToggle={setOpen}>
            <span>controlled body</span>
          </DisclosurePanel>
        );
      }
      renderWithFluent(<ControlledHost />);
      const button = screen.getByRole("button", { name: "Controlled" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText("controlled body")).not.toBeInTheDocument();
      fireEvent.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("controlled body")).toBeInTheDocument();
      fireEvent.click(button);
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText("controlled body")).not.toBeInTheDocument();
      resetGriffelStyles();
    });

    it("renders a headerSlot alongside the title", () => {
      renderWithFluent(
        <DisclosurePanel title="With slot" defaultOpen headerSlot={<span>extra</span>}>
          <span>body</span>
        </DisclosurePanel>,
      );
      expect(screen.getByText("With slot")).toBeInTheDocument();
      expect(screen.getByText("extra")).toBeInTheDocument();
      resetGriffelStyles();
    });

    it("keeps nested disclosures independent", () => {
      renderWithFluent(
        <>
          <DisclosurePanel title="First" defaultOpen>
            <span>first body</span>
          </DisclosurePanel>
          <DisclosurePanel title="Second">
            <span>second body</span>
          </DisclosurePanel>
        </>,
      );
      expect(screen.getByRole("button", { name: "First" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(screen.getByRole("button", { name: "Second" })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      expect(screen.getByText("first body")).toBeInTheDocument();
      expect(screen.queryByText("second body")).not.toBeInTheDocument();
      resetGriffelStyles();
    });
  });

  it("resolves the confirm dialog true when the user confirms", async () => {
    function ConfirmHost(): React.ReactNode {
      const { confirm, dialog } = useConfirmDialog();
      const [result, setResult] = React.useState("pending");
      return (
        <>
          <button
            type="button"
            onClick={() => {
              void confirm({
                title: "Delete profile",
                message: "This cannot be undone.",
                danger: true,
              }).then((ok) => setResult(ok ? "confirmed" : "cancelled"));
            }}
          >
            Delete
          </button>
          <span>{result}</span>
          {dialog}
        </>
      );
    }

    renderWithFluent(<ConfirmHost />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Delete profile")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Confirm", hidden: true }));
    await waitFor(() => expect(screen.getByText("confirmed")).toBeInTheDocument());
    resetGriffelStyles();
  });

  it("resolves the confirm dialog false when the user cancels", async () => {
    function ConfirmHost(): React.ReactNode {
      const { confirm, dialog } = useConfirmDialog();
      const [result, setResult] = React.useState("pending");
      return (
        <>
          <button
            type="button"
            onClick={() => {
              void confirm({ title: "Remove rule", message: "Remove it?" }).then((ok) =>
                setResult(ok ? "confirmed" : "cancelled"),
              );
            }}
          >
            Remove
          </button>
          <span>{result}</span>
          {dialog}
        </>
      );
    }

    renderWithFluent(<ConfirmHost />);
    screen.getByRole("button", { name: /^Remove/ }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Remove rule")).toBeInTheDocument();
    // Wait for the dialog to fully render before clicking Cancel — under parallel
    // load the button may still be aria-hidden mid-transition when fireEvent runs.
    fireEvent.click(await screen.findByRole("button", { name: "Cancel", hidden: true }));
    await waitFor(() => expect(screen.getByText("cancelled")).toBeInTheDocument());
    // The button that asked has focus again, and not the page body.
    await waitFor(() => expect(screen.getByRole("button", { name: /^Remove/ })).toHaveFocus(), {
      timeout: 2000,
    });
    resetGriffelStyles();
  });

  it("keeps the confirm dialog's buttons reachable once it has settled (ST-3)", async () => {
    function ConfirmHost(): React.ReactNode {
      const { confirm, dialog } = useConfirmDialog();
      return (
        <>
          <button type="button" onClick={() => void confirm({ title: "Title", message: "Body" })}>
            Ask
          </button>
          {dialog}
        </>
      );
    }

    renderWithFluent(<ConfirmHost />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    // A zero-sized body makes Tabster see no button to focus, so it hides the
    // dialog itself 250 ms later, and a slow run never finds the button.
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(), {
      timeout: 2000,
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("announces a toast through the toaster", async () => {
    function ToastHost(): React.ReactNode {
      const { toaster, notify } = useToaster();
      return (
        <>
          <button type="button" onClick={() => notify("Saved", "success")}>
            Save
          </button>
          {toaster}
        </>
      );
    }

    renderWithFluent(<ToastHost />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    resetGriffelStyles();
  });

  it("mounts the toaster without adding a second live region", async () => {
    function ToastHost(): React.ReactNode {
      const { toaster, notify } = useToaster();
      return (
        <>
          <button type="button" onClick={() => notify("Saved", "success")}>
            Save
          </button>
          {toaster}
        </>
      );
    }

    renderWithFluent(
      <AnnouncementProvider>
        <ToastHost />
      </AnnouncementProvider>,
    );

    expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
    expect(document.querySelector('[aria-live="polite"]')).toHaveAttribute(
      "data-shell-announcement",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          "Saved",
        ),
      { timeout: 3000 },
    );
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
    resetGriffelStyles();
  });
});
