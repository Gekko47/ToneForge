import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { applyProfileAdoptionPatch } from "../../../src/core/state/profileAdoption";
import {
  loadState,
  saveProfileRecord,
  setActiveProfile,
} from "../../../src/core/state/persistence";
import {
  createRecord,
  effectiveProfile,
  publishDraft,
} from "../../../src/core/domain/ProfileRecord";
import { createEmptyProfile, StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { GovernanceProfile } from "../../../src/core/domain/GovernanceProfile";
import type { StyleProfile } from "../../../src/core/domain/StyleProfile";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import { NO_PROFILE_WORD_CAPABILITIES } from "../../fixtures/noProfileDocument";

const DOCUMENT_TEXT = "The report says \u201cthe works are complete\u201d.";

const mocks = vi.hoisted(() => ({
  acquire: vi.fn(),
  probe: vi.fn(),
  getStructuredSnapshot: vi.fn(),
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: (options: unknown) => mocks.acquire(options),
}));

vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: () => mocks.probe() };
});

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

import ReviewWorkspace from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

interface AcquiredOptions {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
}

function seedPublishedProfile(): string {
  const profile = StyleProfileSchema.parse({
    ...createEmptyProfile("House quotes"),
    typography: { doubleQuotes: "straight" },
  });
  const record = createRecord(profile.id, profile.name, "2026-01-01T00:00:00.000Z", profile);
  const published = publishDraft(record, "2026-01-02T00:00:00.000Z").record;
  saveProfileRecord(published);
  setActiveProfile(published.id);
  return published.id;
}

function renderWorkspace(
  onUpdateProfile?: (patch: { path: readonly string[]; value: unknown }) => void,
) {
  const store = createWorkspaceStore();
  return render(
    <AnnouncementProvider>
      <ReviewWorkspace
        store={store}
        consistencyResult={null}
        onConsistencyResult={vi.fn()}
        lens="style"
        hasProfile
        onOpenSettings={vi.fn()}
        {...(onUpdateProfile === undefined ? {} : { onUpdateProfile })}
      />
    </AnnouncementProvider>,
  );
}

async function openDocumentStyle(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: "Document style ›" }));
  return screen.findByRole("region", { name: "Document style summary" });
}

describe("profile-aware Review workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.acquire.mockReset();
    mocks.probe.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockImplementation((options: AcquiredOptions) =>
      Promise.resolve(
        createProfileReviewContext({
          profile: options.profile,
          policy: options.policy,
          capabilities: options.capabilities,
          text: DOCUMENT_TEXT,
        }),
      ),
    );
    mocks.getStructuredSnapshot.mockResolvedValue({
      contentHash: "hash-profile-review-document",
      documentId: "profile-review-document",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: DOCUMENT_TEXT,
      nodes: [{ type: "paragraph", text: DOCUMENT_TEXT }],
    });
  });

  it("runs the profile-aware review and shows the expectation in the Style lens", async () => {
    const profileId = seedPublishedProfile();
    renderWorkspace();

    expect(screen.queryByText(/Showing checks within this document only/)).toBeNull();
    const summary = await openDocumentStyle();
    expect(within(summary).getByText("Your profile expects Straight.")).toBeInTheDocument();
    expect(within(summary).getByText("Conflicts with profile")).toBeInTheDocument();
    expect(await screen.findByText(/Double quotation marks: Curly/)).toBeInTheDocument();
    expect(screen.queryAllByText(/Use straight double quote/)).toEqual([]);

    const acquired = mocks.acquire.mock.calls[0]?.[0] as AcquiredOptions;
    expect(acquired.profile.id).toBe(profileId);
    expect(acquired.policy.style.id).toBe(profileId);
  });

  it("re-runs the scan against the adopted profile revision", async () => {
    const user = userEvent.setup();
    const profileId = seedPublishedProfile();
    renderWorkspace((patch) => {
      applyProfileAdoptionPatch(patch, "2026-01-03T00:00:00.000Z");
    });

    const summary = await openDocumentStyle();
    expect(screen.getByText("Your profile expects Straight.")).toBeInTheDocument();
    const row = within(summary).getByText("Double quotation marks").closest("li");
    expect(row).not.toBeNull();
    await user.click(
      within(row as HTMLElement).getByRole("button", {
        name: "Update your profile to match the document",
      }),
    );
    await user.click(await screen.findByText("Update profile"));

    await waitFor(() =>
      expect(screen.getByText("Your profile expects Curly.")).toBeInTheDocument(),
    );
    expect(screen.getAllByText("Consistent").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryAllByText(/Use straight double quote/).length).toBe(0));

    const record = loadState().profileRecords[profileId];
    expect(record?.activePublishedRevision).toBeGreaterThan(1);
    expect(record === undefined ? null : effectiveProfile(record)?.typography.doubleQuotes).toBe(
      "curly",
    );
    expect(mocks.acquire.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
