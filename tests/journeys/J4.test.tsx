import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../src/taskpane/workspace/queueStore";
import { countUserEvents } from "../helpers/journey";
import { occurrencesFor, option, reportWith, summary } from "../fixtures/styleGroupFixtures";

const mocks = vi.hoisted(() => ({
  report: null as ReturnType<typeof reportWith> | null,
  rescan: vi.fn(),
  applyStyleGroupResolution: vi.fn(),
  getStructuredSnapshot: vi.fn(),
}));

vi.mock("../../src/taskpane/workspace/useDocumentOnlyReview", () => ({
  useDocumentOnlyReview: () => ({
    status: "ready",
    report: mocks.report,
    error: null,
    retry: vi.fn(),
    rescan: mocks.rescan,
  }),
}));

vi.mock("../../src/taskpane/workspace/services/styleResolutionService", () => ({
  applyStyleGroupResolution: (request: unknown) => mocks.applyStyleGroupResolution(request),
  planStyleGroupResolution: vi.fn(),
}));

vi.mock("../../src/reformat", () => ({
  isTrackedEditingEnabled: () => true,
  isTrackedEditingReadinessKnown: () => true,
}));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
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

function safeReport() {
  const safe = summary({
    groupKey: "typography:double-quotes",
    label: "Double quotation marks",
    status: "mixed",
    profileExpectation: { mode: "single", formId: "straight" },
    safeOneClick: true,
    resolutions: [
      option("follow_profile", "Change 1 occurrence to match your profile", 1),
      option("follow_document", "Change 1 occurrence to match the document", 1),
      option(
        "update_profile",
        "Update your profile to match the document",
        0,
        false,
        0,
        "The profile cannot express this preference yet",
      ),
    ],
  });
  return {
    report: reportWith(
      [safe],
      occurrencesFor(safe, [
        ["straight", 2],
        ["curly", 1],
      ]),
    ),
    groupKey: safe.groupKey,
  };
}

function decisionReport() {
  const decision = summary({
    groupKey: "typography:outer-quotes",
    label: "Outer quotation marks",
    status: "no_dominant",
    profileExpectation: { mode: "silent" },
    safeOneClick: false,
    resolutions: [
      option(
        "follow_profile",
        "Match your profile",
        0,
        false,
        0,
        "The profile does not name one expected form",
      ),
      option("follow_document", "Change 2 occurrences to match the document", 2),
      option(
        "update_profile",
        "Update your profile to match the document",
        0,
        false,
        0,
        "The profile cannot express this preference yet",
      ),
    ],
  });
  return {
    report: reportWith(
      [decision],
      occurrencesFor(decision, [
        ["straight", 2],
        ["curly", 2],
      ]),
    ),
    groupKey: decision.groupKey,
  };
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
        onBack={vi.fn()}
        onOpenProfile={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    </AnnouncementProvider>,
  );
  return { store };
}

describe("J4 - fix a Style group", () => {
  beforeEach(() => {
    mocks.applyStyleGroupResolution.mockReset();
    mocks.rescan.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.applyStyleGroupResolution.mockResolvedValue({ verified: true, changedCount: 1 });
    mocks.rescan.mockImplementation(async () => reportWith([], []));
    mocks.getStructuredSnapshot.mockResolvedValue({
      contentHash: "hash-j4",
      nodes: [{ type: "paragraph", text: "A paragraph." }],
    });
  });

  it("applies an exact, safe group in one action", async () => {
    const { report, groupKey } = safeReport();
    mocks.report = report;
    const { store } = renderWorkspace();
    const counter = countUserEvents();

    const applyOption = await screen.findByRole("button", {
      name: "Change 1 occurrence to match your profile",
    });
    await counter.user.click(applyOption);

    await waitFor(() =>
      expect(mocks.applyStyleGroupResolution).toHaveBeenCalledWith(
        expect.objectContaining({ groupKey, optionId: "follow_profile" }),
      ),
    );
    expect(counter.count).toBe(1);
    await waitFor(() => expect(store.getStatus(groupKey)).toBe("fixed"));
  });

  it("fixes a group requiring a decision in at most three actions", async () => {
    const { report, groupKey } = decisionReport();
    mocks.report = report;
    const { store } = renderWorkspace();
    const counter = countUserEvents();

    const summaryRegion = await screen.findByRole("region", {
      name: "Document style summary",
    });
    await counter.user.click(
      within(summaryRegion).getByRole("button", { name: /Outer quotation marks/ }),
    );
    const choose = await screen.findByRole("button", {
      name: "Change 2 occurrences to match the document",
    });
    await counter.user.click(choose);
    await counter.user.click(await screen.findByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(mocks.applyStyleGroupResolution).toHaveBeenCalledWith(
        expect.objectContaining({ groupKey, optionId: "follow_document" }),
      ),
    );
    expect(counter.count).toBeLessThanOrEqual(3);
    await waitFor(() => expect(store.getStatus(groupKey)).toBe("fixed"));
  });
});
