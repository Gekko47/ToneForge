// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetPersistedStore } from "../../src/taskpane/state/usePersistedState";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import WorkspaceRoute from "../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../src/taskpane/workspace/WorkspaceStoreProvider";
import { countUserEvents } from "../helpers/journey";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../fixtures/noProfileDocument";

vi.mock("../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: async () => createNoProfileDocumentContext(),
}));
vi.mock("../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES,
}));
vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => {
    throw new Error("not needed for Style");
  },
}));

function JourneyHost(): React.ReactNode {
  const [open, setOpen] = React.useState(true);
  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        {open ? (
          <>
            <button onClick={() => setOpen(false)}>Leave</button>
            <WorkspaceRoute
              page="workspace"
              hasProfile={false}
              onNavigate={() => undefined}
              onOpenProfile={() => undefined}
              onOpenSettings={() => undefined}
            />
          </>
        ) : (
          <button onClick={() => setOpen(true)}>Review document</button>
        )}
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}

describe("J7 — continue triage after a pause", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
  });

  it("keeps each status for the session and copies the record", async () => {
    const counter = countUserEvents();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<JourneyHost />);
    await counter.user.click(
      (await screen.findAllByRole("button", { name: /This date is ambiguous/ }))[0]!,
    );
    await counter.user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    await counter.user.click(screen.getByRole("button", { name: "Style" }));
    const counts = screen.getByText(/^\d+ of \d+$/).textContent ?? "";
    expect(counts).toMatch(/^1 of /);
    await counter.user.click(screen.getByRole("button", { name: "Leave" }));
    counter.reset();

    await counter.user.click(screen.getByRole("button", { name: "Review document" }));
    expect(await screen.findByText(counts)).toBeInTheDocument();
    expect(counter.count).toBe(1);
    await counter.user.click(screen.getByRole("button", { name: "Showing: Open" }));
    await counter.user.click(await screen.findByRole("menuitem", { name: "Copy review log" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("This date is ambiguous"));
  });
});
