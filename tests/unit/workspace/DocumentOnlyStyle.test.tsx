import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  acquire: vi.fn(),
  probe: vi.fn(),
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: () => mocks.acquire(),
}));

vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return {
    ...actual,
    probeWordCapabilities: () => mocks.probe(),
  };
});

import DocumentOnlyStyle from "../../../src/taskpane/workspace/pages/DocumentOnlyStyle";

function renderPage(overrides: { onBack?: () => void; onOpenProfile?: () => void } = {}) {
  const onBack = overrides.onBack ?? vi.fn();
  const onOpenProfile = overrides.onOpenProfile ?? vi.fn();
  render(
    <AnnouncementProvider>
      <DocumentOnlyStyle onBack={onBack} onOpenProfile={onOpenProfile} />
    </AnnouncementProvider>,
  );
  return { onBack, onOpenProfile };
}

describe("DocumentOnlyStyle", () => {
  beforeEach(() => {
    mocks.probe.mockReset();
    mocks.acquire.mockReset();
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockResolvedValue(createNoProfileDocumentContext());
  });

  it("renders the banner, coverage and profile-free findings when ready", async () => {
    renderPage();

    expect(
      screen.getByText(
        /Showing consistency checks only\. Create a style profile to also check against your house style\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Style profile" })).toBeInTheDocument();

    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(
      screen.getByText(/The double quotes in this paragraph do not pair up/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Empty "Heading 1" paragraph/)).toBeInTheDocument();
    expect(screen.getByText(/Unknown Word style "Custom Report Style"/)).toBeInTheDocument();
    expect(screen.getAllByRole("article").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("region", { name: "Coverage" })).toBeInTheDocument();
    expect(screen.getByText(/Skipped checks/)).toHaveTextContent(/requires a style profile/);
    expect(screen.getByRole("button", { name: "Acknowledge and skip" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not an issue" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fix" })).toBeDisabled();
  });

  it("shows the scanning state while the scan is running", async () => {
    mocks.acquire.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getByText("Checking the document…")).toBeInTheDocument();
  });

  it("shows the error state and retries on request", async () => {
    mocks.acquire
      .mockRejectedValueOnce(new Error("The document could not be read in this host."))
      .mockResolvedValue(createNoProfileDocumentContext());
    renderPage();

    expect(await screen.findByText(/could not be read in this host/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(mocks.acquire).toHaveBeenCalledTimes(2);
  });

  it("wires the breadcrumb back action and the Style profile button", async () => {
    const onBack = vi.fn();
    const onOpenProfile = vi.fn();
    renderPage({ onBack, onOpenProfile });

    await screen.findByText(/This date is ambiguous/);
    await userEvent.click(screen.getByRole("button", { name: "Back to Home" }));
    await userEvent.click(screen.getByRole("button", { name: "Style profile" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it("marks a finding acknowledged through the presenter callback", async () => {
    renderPage();

    await screen.findByText(/This date is ambiguous/);
    await userEvent.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    expect(screen.getAllByText("Acknowledged").length).toBeGreaterThan(0);
  });

  it("does not rescan when the component re-renders", async () => {
    const { rerender } = render(
      <AnnouncementProvider>
        <DocumentOnlyStyle onBack={vi.fn()} onOpenProfile={vi.fn()} />
      </AnnouncementProvider>,
    );
    await screen.findByText(/This date is ambiguous/);
    expect(mocks.acquire).toHaveBeenCalledTimes(1);
    rerender(
      <AnnouncementProvider>
        <DocumentOnlyStyle onBack={vi.fn()} onOpenProfile={vi.fn()} />
      </AnnouncementProvider>,
    );
    await waitFor(() => expect(mocks.acquire).toHaveBeenCalledTimes(1));
  });
});
