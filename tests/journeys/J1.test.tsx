import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../src/word/capabilityProbe";
import WorkspaceRoute from "../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../src/taskpane/workspace/WorkspaceStoreProvider";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { countUserEvents } from "../helpers/journey";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  acquire: vi.fn(),
  probe: vi.fn(),
}));

vi.mock("../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: () => mocks.acquire(),
}));

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return {
    ...actual,
    probeWordCapabilities: () => mocks.probe(),
  };
});

function JourneyHost(): React.ReactNode {
  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        <WorkspaceRoute
          page="workspace"
          hasProfile={false}
          onNavigate={vi.fn()}
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}

describe("J1 — first useful Style result", () => {
  beforeEach(() => {
    mocks.probe.mockReset();
    mocks.acquire.mockReset();
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockResolvedValue(createNoProfileDocumentContext());
  });

  it("reaches a Style finding as soon as the pane opens, with no profile", async () => {
    const counter = countUserEvents();
    render(<JourneyHost />);

    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(screen.getByText(/Showing consistency checks only/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(1);
    expect(counter.count).toBe(0);
  });

  it("opens the no-profile Style lens in the shared workspace route shell", async () => {
    const counter = countUserEvents();
    render(
      <AnnouncementProvider>
        <WorkspaceStoreProvider>
          <WorkspaceRoute
            page="review"
            hasProfile={false}
            onNavigate={vi.fn()}
            onOpenProfile={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </WorkspaceStoreProvider>
      </AnnouncementProvider>,
    );

    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(screen.getByText(/Showing consistency checks only/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-page="workspace"]').length).toBe(1);
    expect(document.querySelector('[data-page="review"]')).toBeNull();
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "Style checks" })).toBeNull();
    expect(counter.count).toBe(0);
  });
});
