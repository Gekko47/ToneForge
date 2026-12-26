/**
 * Findings UX §9 A2: one exact finding is applied from the pane through the
 * reviewed-apply path, and no item leads with a button that cannot be pressed.
 */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import type { GovernanceProfile } from "../../../src/core/domain/GovernanceProfile";
import { createRecord, publishDraft } from "../../../src/core/domain/ProfileRecord";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../src/core/domain/StyleProfile";
import {
  loadState,
  saveProfileRecord,
  setActiveProfile,
  updateGovernancePolicy,
} from "../../../src/core/state/persistence";
import type { DocumentNode } from "../../../src/core/domain/DocumentSnapshot";
import type { ApplyReviewedPlanOptions } from "../../../src/reformat/orchestrator";
import { validatePlanBeforeApply } from "../../../src/word/revisionAdapter";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import { NO_PROFILE_WORD_CAPABILITIES } from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  text: "The work  is complete.",
  acquire: vi.fn(),
  applyReviewedPlan: vi.fn(),
  trackedOn: true,
  /* Set to the scanned report's hash to stand for an unchanged document. */
  hash: null as string | null,
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: (options: unknown) => mocks.acquire(options),
}));

vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES };
});

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    contentHash: mocks.hash ?? `hash-${mocks.text.length}`,
    documentId: "doc-a2",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: mocks.text,
    nodes: [{ nodeId: "node-0", type: "paragraph", text: mocks.text }],
  }),
}));

vi.mock("../../../src/reformat/orchestrator", () => ({
  applyReviewedPlan: (request: unknown) => mocks.applyReviewedPlan(request),
}));

vi.mock("../../../src/reformat", () => ({ isTrackedEditingEnabled: () => mocks.trackedOn }));

vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => undefined,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => undefined,
  isGeneralRoleConfigured: () => false,
}));

import type { StyleScan } from "../../../src/taskpane/workspace/useDocumentOnlyReview";
import ReviewWorkspace from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

interface Acquired {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
}

function seedProfile(): void {
  const profile = StyleProfileSchema.parse(createEmptyProfile("A2 profile"));
  const record = createRecord(profile.id, profile.name, "2026-01-01T00:00:00.000Z", profile);
  const published = publishDraft(record, "2026-01-02T00:00:00.000Z").record;
  saveProfileRecord(published);
  setActiveProfile(published.id);
}

/** Save a policy that lets changes into paragraphs holding a quotation. */
function unprotectQuotations(): void {
  const { activeProfileId, governanceProfiles } = loadState();
  const policy = governanceProfiles[activeProfileId!]!;
  updateGovernancePolicy(policy.id, {
    ...policy,
    protection: { ...policy.protection, protectQuotedText: false },
  });
}

describe("applying one finding", () => {
  beforeEach(() => {
    window.localStorage.clear();
    seedProfile();
    mocks.text = "The work  is complete.";
    mocks.trackedOn = true;
    mocks.hash = null;
    mocks.acquire.mockReset();
    mocks.acquire.mockImplementation((options: Acquired) =>
      Promise.resolve(createProfileReviewContext({ ...options, text: mocks.text })),
    );
    mocks.applyReviewedPlan.mockReset();
    mocks.applyReviewedPlan.mockImplementation(async () => {
      mocks.text = "The work is complete.";
      return { applied: true, verified: true, results: [{ applied: true }] };
    });
  });

  it("sends one reviewed plan and keeps the item as fixed", async () => {
    const user = userEvent.setup();
    const store = createWorkspaceStore();
    render(
      <AnnouncementProvider>
        <ReviewWorkspace
          store={store}
          consistencyResult={null}
          onConsistencyResult={vi.fn()}
          lens="style"
          hasProfile
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </AnnouncementProvider>,
    );

    await waitFor(() => expect(store.getSnapshot().items.length).toBeGreaterThan(0));
    for (const item of store.getSnapshot().items) {
      const first = item.resolutions.find((entry) => entry.placement === "decision");
      expect(first === undefined || first.enabled).toBe(true);
    }
    const key = store.getSnapshot().items[0]!.key;

    await user.click(
      (await screen.findAllByRole("button", { name: /^(Fix|Change|Remove)\b/ }))[0]!,
    );

    await waitFor(() => expect(mocks.applyReviewedPlan).toHaveBeenCalledTimes(1));
    expect(mocks.applyReviewedPlan).toHaveBeenCalledWith(
      expect.objectContaining({ plan: expect.objectContaining({ changes: expect.any(Array) }) }),
    );
    await waitFor(() => expect(store.getStatus(key)).toBe("fixed"));
  });

  it("never reaches the apply path while tracked editing is off", async () => {
    const user = userEvent.setup();
    mocks.trackedOn = false;
    const store = createWorkspaceStore();
    render(
      <AnnouncementProvider>
        <ReviewWorkspace
          store={store}
          consistencyResult={null}
          onConsistencyResult={vi.fn()}
          lens="style"
          hasProfile
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </AnnouncementProvider>,
    );

    await waitFor(() => expect(store.getSnapshot().items.length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: /^(Fix|Change|Remove)\b/ })).toBeNull();
    await user.click(document.querySelector<HTMLElement>("[data-row] button")!);

    expect(screen.queryByRole("button", { name: /^(Fix|Change|Remove)\b/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Turn on tracked editing" })).toBeInTheDocument();
    expect(mocks.applyReviewedPlan).not.toHaveBeenCalled();
  });

  it("does not scan again on returning to an unchanged document", async () => {
    let scan: StyleScan | null = null;
    const page = () => (
      <AnnouncementProvider>
        <ReviewWorkspace
          store={createWorkspaceStore()}
          consistencyResult={null}
          onConsistencyResult={vi.fn()}
          lens="style"
          hasProfile
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
          styleScan={{ scan, setScan: (next) => (scan = next), request: 0 }}
        />
      </AnnouncementProvider>
    );
    const first = render(page());
    await waitFor(() => expect(scan).not.toBeNull());
    first.unmount();
    mocks.hash = scan!.report.documentIdentity.contentHash;

    render(page());

    await screen.findAllByRole("button", { name: /^(Fix|Change|Remove)\b/ });
    expect(mocks.acquire).toHaveBeenCalledTimes(1);

    // A new policy is a different review, although the text is the same.
    cleanup();
    unprotectQuotations();
    render(page());
    await waitFor(() => expect(mocks.acquire).toHaveBeenCalledTimes(2));
  });

  it("applies in a quoting paragraph once the author has unprotected quotations", async () => {
    unprotectQuotations();
    mocks.text = 'He said "yes"  and left.';
    const store = createWorkspaceStore();
    render(
      <AnnouncementProvider>
        <ReviewWorkspace
          store={store}
          consistencyResult={null}
          onConsistencyResult={vi.fn()}
          lens="style"
          hasProfile
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </AnnouncementProvider>,
    );
    await userEvent.click(
      (await screen.findAllByRole("button", { name: /^(Fix|Change|Remove)\b/ }))[0]!,
    );
    await waitFor(() => expect(mocks.applyReviewedPlan).toHaveBeenCalledTimes(1));

    // The real gate, on what the pane sent.
    const sent = mocks.applyReviewedPlan.mock.calls[0]![0] as ApplyReviewedPlanOptions;
    const nodes = [
      {
        nodeId: "profile-review-p1",
        type: "paragraph",
        text: mocks.text,
        sourcePath: "body/paragraphs/0",
        sourceRange: { nodeId: "profile-review-p1", startOffset: 0, endOffset: 40 },
        editable: true,
        protectionReason: "quoted-text",
      } as unknown as DocumentNode,
    ];
    const gate = (policy = sent.governanceProfile, version = policy?.version) =>
      validatePlanBeforeApply(sent.plan, false, nodes, version, policy).join(" ");

    expect(gate()).toBe("");
    expect(validatePlanBeforeApply(sent.plan, false, nodes, 2).join(" ")).toContain("quoted-text");
    expect(gate(sent.governanceProfile, 3)).toContain("policy revision mismatch");
  });
});
