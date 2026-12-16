import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TrackedEditingSettingsSection from "../../../../src/taskpane/components/TrackedEditingSettingsSection";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";

const prepareReformatHost = vi.fn();
const STORAGE_KEY = "ToneForge.TrackedEditingEnabled";

vi.mock("../../../../src/reformat", () => ({
  isTrackedEditingEnabled: () => false,
  prepareReformatHost: (...args: unknown[]) => prepareReformatHost(...args),
  setTrackedEditingEnabled: (enabled: boolean) => {
    window.localStorage.setItem("ToneForge.TrackedEditingEnabled", String(enabled));
  },
}));

function switchControl(): HTMLElement {
  return screen.getByRole("switch", { name: /tracked changes/i });
}

async function setup(): Promise<ReturnType<typeof userEvent.setup>> {
  render(
    <AnnouncementProvider>
      <TrackedEditingSettingsSection />
    </AnnouncementProvider>,
  );
  return userEvent.setup();
}

describe("TrackedEditingSettingsSection", () => {
  beforeEach(() => {
    window.localStorage.clear();
    prepareReformatHost.mockReset();
  });

  it("persists the preference before running the non-destructive host probe", async () => {
    const user = await setup();
    // The enable path records the user's intent before the non-destructive
    // prepareReformatHost() probe, so the stored flag is already true while the
    // probe runs. The probe does not read the flag; refusal reverts it.
    prepareReformatHost.mockImplementation(async () => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe("true");
      return { supportsRevisions: true };
    });

    await user.click(switchControl());

    await waitFor(() => {
      expect(switchControl()).toBeChecked();
    });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("true");
  });

  it("reverts and explains when the host refuses the revision capability", async () => {
    const user = await setup();
    prepareReformatHost.mockResolvedValue({ supportsRevisions: false });

    await user.click(switchControl());

    await waitFor(() => {
      expect(switchControl()).not.toBeChecked();
    });
    expect(screen.getByText(/does not expose the revision capability/i)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /does not expose the revision capability/i,
      ),
    );
  });

  it("disarms immediately when switched off", async () => {
    const user = await setup();
    prepareReformatHost.mockResolvedValue({ supportsRevisions: true });
    await user.click(switchControl());
    await waitFor(() => {
      expect(switchControl()).toBeChecked();
    });

    await user.click(switchControl());
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe("false");
    });
  });
});
