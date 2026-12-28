import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../src/word/capabilityProbe";
import type { AnalysisCapabilities } from "../../src/analysis/analysisContext";
import type { GovernanceProfile } from "../../src/core/domain/GovernanceProfile";
import { createRecord, effectiveProfile, publishDraft } from "../../src/core/domain/ProfileRecord";
import { createEmptyProfile, StyleProfileSchema } from "../../src/core/domain/StyleProfile";
import type { StyleProfile } from "../../src/core/domain/StyleProfile";
import { applyProfileAdoptionPatch } from "../../src/core/state/profileAdoption";
import { loadState, saveProfileRecord, setActiveProfile } from "../../src/core/state/persistence";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../src/taskpane/workspace/queueStore";
import { countUserEvents } from "../helpers/journey";
import { createProfileReviewContext } from "../fixtures/profileReviewDocument";
import { NO_PROFILE_WORD_CAPABILITIES } from "../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  documentText: "",
  acquire: vi.fn(),
  probe: vi.fn(),
  getStructuredSnapshot: vi.fn(),
  applyStyleGroupResolution: vi.fn(),
  appliedRequests: [] as unknown[],
  tracked: vi.fn(),
  reject: vi.fn(),
}));

vi.mock("../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: (options: unknown) => mocks.acquire(options),
}));

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: () => mocks.probe() };
});

vi.mock("../../src/word/takeBack", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readTrackedList: () => mocks.tracked(),
  rejectWritten: (after: unknown, ours: unknown) => mocks.reject(after, ours),
}));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../src/taskpane/workspace/services/styleResolutionService", () => ({
  applyStyleGroupResolution: (request: unknown) => mocks.applyStyleGroupResolution(request),
  planStyleGroupResolution: vi.fn(),
}));

vi.mock("../../src/reformat", () => ({
  isTrackedEditingEnabled: () => true,
  isTrackedEditingReadinessKnown: () => true,
}));

vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => undefined,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => undefined,
  isGeneralRoleConfigured: () => false,
}));

import ReviewWorkspace from "../../src/taskpane/workspace/pages/ReviewWorkspace";

interface AcquiredOptions {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
}

interface ApplyRequest {
  groupKey: string;
  optionId: string;
}

const QUOTE_TEXT = 'He said "yes" and "more" and \u201cno\u201d.';
const QUOTE_FIXED_TEXT = 'He said "yes" and "more" and "no".';
const DOTS_TEXT = "Costs, e.g. plant, e.g. labour and eg fuel.";
const DOTS_FIXED_TEXT = "Costs, e.g. plant, e.g. labour and e.g. fuel.";

function seedActiveProfile(typography: Partial<StyleProfile["typography"]> = {}): string {
  const base = createEmptyProfile("J4 profile");
  const profile = StyleProfileSchema.parse({
    ...base,
    typography: { ...base.typography, ...typography },
  });
  const record = createRecord(profile.id, profile.name, "2026-01-01T00:00:00.000Z", profile);
  const published = publishDraft(record, "2026-01-02T00:00:00.000Z").record;
  saveProfileRecord(published);
  setActiveProfile(published.id);
  return published.id;
}

function renderWorkspace() {
  const store = createWorkspaceStore();
  render(
    <AnnouncementProvider>
      <ReviewWorkspace
        store={store}
        consistencyResult={null}
        onConsistencyResult={vi.fn()}
        lens="style"
        hasProfile
        onOpenSettings={vi.fn()}
        onUpdateProfile={(patch) => {
          applyProfileAdoptionPatch(patch, new Date().toISOString());
        }}
      />
    </AnnouncementProvider>,
  );
  return { store };
}

async function openDocumentStyle(user: {
  click: (element: Element) => Promise<void>;
}): Promise<HTMLElement> {
  await user.click(await screen.findByRole("button", { name: "Document style ›" }));
  return screen.getByRole("region", { name: "Document style summary" });
}

describe("J4 - fix a Style group", () => {
  beforeEach(() => {
    mocks.documentText = QUOTE_TEXT;
    mocks.acquire.mockReset();
    mocks.probe.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.applyStyleGroupResolution.mockReset();
    mocks.appliedRequests = [];
    mocks.tracked.mockResolvedValue(null);
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockImplementation((options: AcquiredOptions) =>
      Promise.resolve(
        createProfileReviewContext({
          profile: options.profile,
          policy: options.policy,
          capabilities: options.capabilities,
          text: mocks.documentText,
        }),
      ),
    );
    mocks.getStructuredSnapshot.mockImplementation(async () => ({
      contentHash: `hash-${mocks.documentText.length}`,
      documentId: "doc-j4",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: mocks.documentText,
      nodes: [{ type: "paragraph", text: mocks.documentText }],
    }));
    mocks.applyStyleGroupResolution.mockImplementation(async (request: ApplyRequest) => {
      mocks.appliedRequests.push(request);
      if (request.groupKey === "typography:double-quotes") mocks.documentText = QUOTE_FIXED_TEXT;
      if (request.groupKey.startsWith("abbreviation:")) mocks.documentText = DOTS_FIXED_TEXT;
      return {
        applied: true,
        verified: true,
        changedCount: 1,
        refusal: null,
        findings: [],
        manual: [],
        results: [],
      };
    });
  });

  it("applies an exact, safe group in one action through the real review path", async () => {
    seedActiveProfile({ doubleQuotes: "straight" });
    mocks.documentText = QUOTE_TEXT;
    const { store } = renderWorkspace();
    const counter = countUserEvents();

    const fix = await screen.findByRole("button", { name: /^Change \d+ to Straight$/ });
    await counter.user.click(fix);

    await waitFor(() =>
      expect(mocks.applyStyleGroupResolution).toHaveBeenCalledWith(
        expect.objectContaining({
          groupKey: "typography:double-quotes",
          optionId: "follow_profile",
        }),
      ),
    );
    const applied = mocks.appliedRequests[0] as {
      report: { variantGroups: { groupKey: string; safeOneClick: boolean }[] };
    };
    expect(
      applied.report.variantGroups.find((group) => group.groupKey === "typography:double-quotes")
        ?.safeOneClick,
    ).toBe(true);
    expect(counter.count).toBe(1);
    expect(await screen.findByText("Changed 1 place, tracked in Word.")).toBeInTheDocument();
    // Fixed work stays on the record after the re-scan drops the finding.
    await waitFor(() => expect(store.getStatus("typography:double-quotes")).toBe("fixed"));
    expect(store.getSnapshot().itemsByEngine.style.map((item) => item.key)).toContain(
      "typography:double-quotes",
    );
  });

  it("takes the change back even while the scan after it is still running", async () => {
    seedActiveProfile({ doubleQuotes: "straight" });
    mocks.tracked.mockResolvedValueOnce(["theirs"]).mockResolvedValueOnce(["theirs", "ours"]);
    mocks.reject.mockResolvedValue(true);
    renderWorkspace();
    const user = userEvent.setup();
    const fix = await screen.findByRole("button", { name: /^Change \d+ to Straight$/ });
    mocks.acquire.mockImplementation(() => new Promise(() => undefined));
    await user.click(fix);
    await user.click(await screen.findByRole("button", { name: "Take back" }));
    await waitFor(() => expect(mocks.reject).toHaveBeenCalledWith(["theirs", "ours"], [1]));
  });

  it("fixes a group requiring a decision in at most three actions", async () => {
    seedActiveProfile();
    mocks.documentText = DOTS_TEXT;
    const { store } = renderWorkspace();
    const counter = countUserEvents();

    await counter.user.click(await screen.findByRole("button", { name: /Dots in e\.g\./ }));
    const forms = within(screen.getByRole("group", { name: "Which form?" })).getAllByRole("button");
    await counter.user.click(forms.find((form) => !form.hasAttribute("disabled"))!);
    await counter.user.click(screen.getByRole("button", { name: /^Change 1 to / }));

    await waitFor(() =>
      expect(mocks.applyStyleGroupResolution).toHaveBeenCalledWith(
        expect.objectContaining({
          groupKey: expect.stringMatching(/^abbreviation:/),
          optionId: "follow_document",
        }),
      ),
    );
    expect(counter.count).toBeLessThanOrEqual(3);
    const groupKey = (mocks.appliedRequests[0] as ApplyRequest).groupKey;
    await waitFor(() => expect(store.getStatus(groupKey)).toBe("fixed"));
  });

  it("adopts the document convention and re-runs the real review", async () => {
    const user = userEvent.setup();
    const profileId = seedActiveProfile();
    mocks.documentText = QUOTE_TEXT;
    renderWorkspace();

    const summary = await openDocumentStyle(user);
    expect(within(summary).getByText("Your profile expects Curly.")).toBeInTheDocument();
    expect(within(summary).getByText("Conflicts with profile")).toBeInTheDocument();

    const row = within(summary).getByText("Double quotation marks").closest("li");
    expect(row).not.toBeNull();
    await user.click(
      within(row as HTMLElement).getByRole("button", {
        name: "Update your profile to match the document",
      }),
    );
    await user.click(await screen.findByText("Update profile"));

    await waitFor(() =>
      expect(screen.getByText("Your profile expects Straight.")).toBeInTheDocument(),
    );
    // The group carries the change, so the same marks are not listed again one by one.
    expect(await screen.findByText(/^Change 2 to Straight$/)).toBeInTheDocument();
    expect(screen.queryAllByText(/Use (?:straight|curly) double quote/)).toEqual([]);

    const record = loadState().profileRecords[profileId];
    expect(record?.activePublishedRevision).toBeGreaterThan(1);
    expect(record === undefined ? null : effectiveProfile(record)?.typography.doubleQuotes).toBe(
      "straight",
    );
  });
});
