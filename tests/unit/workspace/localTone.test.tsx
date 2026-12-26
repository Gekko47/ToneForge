/** The part of Tone that needs no AI, provider or permission (TN-1, ADR-0188). */
import React, { useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as StaleModule from "../../../src/taskpane/workspace/useWorkspaceStale";
import { documentOnlyPolicy } from "../../../src/analysis/deterministic/documentOnlyPolicy";
import type { DocumentStructure } from "../../../src/analysis/structure";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { localToneNotes } from "../../../src/taskpane/workspace/coverageNotes";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { isLocalTone } from "../../../src/taskpane/workspace/reviewItem";
import { sampleReviewItem } from "../../fixtures/reviewItems";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import {
  NO_PROFILE_CAPABILITIES,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";
import { inventedStructure } from "../../helpers/inventedTone";

const mocks = vi.hoisted(() => ({
  runToneReview: vi.fn(),
  acquire: vi.fn(),
  goToPassage: vi.fn(),
  structure: null as unknown,
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: () => mocks.acquire(),
}));
vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<typeof CapabilityProbeModule>()),
  probeWordCapabilities: () => Promise.resolve(NO_PROFILE_WORD_CAPABILITIES),
}));
vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => undefined,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => undefined,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => undefined,
  isGeneralRoleConfigured: () => false,
}));
vi.mock("../../../src/analysis/tone/toneEngine", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runToneReview: mocks.runToneReview,
}));
vi.mock("../../../src/taskpane/workspace/goToPassage", () => ({ goToPassage: mocks.goToPassage }));
vi.mock("../../../src/taskpane/workspace/useWorkspaceStale", async (importOriginal) => {
  const real = await importOriginal<typeof StaleModule>();
  return {
    ...real,
    useWorkspaceStale: (options: StaleModule.WorkspaceStaleOptions) =>
      real.useWorkspaceStale({
        ...options,
        readStructure: readInvented,
      }),
  };
});
const readInvented = (): Promise<DocumentStructure> =>
  Promise.resolve(mocks.structure as DocumentStructure);

import ReviewWorkspace, {
  type ReviewWorkspaceProps,
} from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

const LINES = [
  "# 1. Introduction",
  "I am instructed by the Defendant to report on the delay to the roof.",
  "# 5. Delay",
  "The delay was egregious. The roof was finished in May 2021.",
  "In my opinion the contractor was negligent in leaving the roof open.",
];
const LOADED = /egregious/;

function Harness({ lens }: Pick<ReviewWorkspaceProps, "lens">): React.ReactNode {
  const [store] = useState(createWorkspaceStore);
  return (
    <AnnouncementProvider>
      <ReviewWorkspace
        store={store}
        consistencyResult={null}
        onConsistencyResult={vi.fn()}
        lens={lens}
        hasProfile={false}
        onOpenProfile={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    </AnnouncementProvider>
  );
}

describe("Tone with no provider and no permission", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.structure = inventedStructure(LINES);
    const { profile, governance } = documentOnlyPolicy();
    mocks.acquire.mockResolvedValue(
      createProfileReviewContext({
        profile,
        policy: governance,
        capabilities: NO_PROFILE_CAPABILITIES,
        text: LINES.join(" "),
      }),
    );
  });

  it("lists a loaded word under Tone, not Style, and sends nothing", async () => {
    const { rerender } = render(<Harness lens="tone" />);
    expect(await screen.findByRole("button", { name: LOADED })).toBeInTheDocument();

    rerender(<Harness lens="style" />);
    expect(screen.queryByRole("button", { name: LOADED })).toBeNull();
    expect(mocks.runToneReview).not.toHaveBeenCalled();
  });

  it("opens the finding, goes to the passage, and lets the author skip it", async () => {
    const user = userEvent.setup();
    render(<Harness lens="tone" />);
    await user.click(await screen.findByRole("button", { name: LOADED }));
    expect(screen.getByText(/Found on this computer/)).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /^Go to/ })[0] as HTMLElement);
    expect(mocks.goToPassage).toHaveBeenCalledWith(
      expect.objectContaining({ evidence: "egregious" }),
      expect.any(String),
      expect.any(Function),
    );

    await user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: LOADED })).toBeNull());
    expect(mocks.runToneReview).not.toHaveBeenCalled();
  });

  it("accepts legal conclusions for the whole report in one press", async () => {
    const user = userEvent.setup();
    render(<Harness lens="tone" />);
    await user.click(await screen.findByRole("button", { name: /legal/i }));
    await user.click(screen.getByRole("button", { name: "Within my instructions" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /legal/i })).toBeNull());
  });

  it("counts what was compared, and never calls Tone clean on this part alone", async () => {
    mocks.structure = inventedStructure(["The roof was finished in May 2021."]);
    render(<Harness lens="tone" />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /What was checked/ }));
    expect(await screen.findByRole("region", { name: "Tone: on this computer" })).toBeVisible();
    expect(screen.getByText(/On this computer: 1 paragraph compared/)).toBeInTheDocument();
    expect(screen.queryByText(/No differences found in Tone/)).toBeNull();
  });
});

describe("withdrawing permission for Tone", () => {
  it("drops the AI findings and keeps what this computer found", () => {
    const store = createWorkspaceStore();
    const local = sampleReviewItem({ key: "a", engine: "tone", itemClass: "tone-local.advocacy" });
    const ai = sampleReviewItem({ key: "b", engine: "tone", itemClass: "tone.T1" });
    act(() => {
      store.setItems("tone", [local, ai]);
      store.setStatus("a", "acknowledged");
      store.clear("tone", isLocalTone);
    });
    expect(store.getSnapshot().items.map(({ key }) => key)).toEqual(["a"]);
    expect(store.getStatus("a")).toBe("acknowledged");
  });
});

describe("what was checked: Tone on this computer", () => {
  it("names sections and qualities it could not judge", () => {
    expect(
      localToneNotes({ findings: [], paragraphs: 12, sections: 4, unnamedSections: 1, noNorm: 2 }),
    ).toEqual([
      expect.stringContaining("12 paragraphs"),
      expect.stringContaining("1 section was not clear"),
      expect.stringContaining("2 measured tone qualities"),
    ]);
  });
});
