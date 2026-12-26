/** The part of Substance that needs no AI: dates and sums, found on this computer (SB-13). */
import React, { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as ConsistencyModule from "../../../src/analysis/consistency";
import { documentOnlyPolicy } from "../../../src/analysis/deterministic/documentOnlyPolicy";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { figureNotes, sourceNotes } from "../../../src/taskpane/workspace/coverageNotes";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import {
  NO_PROFILE_CAPABILITIES,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({ runConsistencyReview: vi.fn(), acquire: vi.fn() }));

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
vi.mock("../../../src/analysis/consistency", async (importOriginal) => ({
  ...(await importOriginal<typeof ConsistencyModule>()),
  runConsistencyReview: mocks.runConsistencyReview,
}));

import ReviewWorkspace, {
  type ReviewWorkspaceProps,
} from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

const TEXT = "The meeting took place on Monday 5 March 2024.";
const ROW = /5 March 2024/;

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

describe("Substance with no provider and no permission", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    const { profile, governance } = documentOnlyPolicy();
    mocks.acquire.mockResolvedValue(
      createProfileReviewContext({
        profile,
        policy: governance,
        capabilities: NO_PROFILE_CAPABILITIES,
        text: TEXT,
      }),
    );
  });

  it("lists a wrong weekday under Substance, not Style, and sends nothing", async () => {
    const { rerender } = render(<Harness lens="substance" />);
    expect(await screen.findByRole("button", { name: ROW })).toBeInTheDocument();

    rerender(<Harness lens="style" />);
    expect(screen.queryByRole("button", { name: ROW })).toBeNull();
    expect(mocks.runConsistencyReview).not.toHaveBeenCalled();
  });

  it("opens the finding, says how it was found, and lets the author skip it", async () => {
    const user = userEvent.setup();
    render(<Harness lens="substance" />);
    await user.click(await screen.findByRole("button", { name: ROW }));

    expect(screen.getByText(/Worked out on this computer/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: ROW })).toBeNull());
  });

  it("counts the dates and sums under What was checked", async () => {
    render(<Harness lens="all" />);
    await screen.findByRole("button", { name: ROW });
    await userEvent.setup().click(screen.getByRole("button", { name: "What was checked ›" }));

    const region = screen.getByRole("region", { name: "Substance: dates and sums" });
    expect(region).not.toHaveTextContent("Everything");
    expect(
      screen.getByText("On this computer: 1 date, 0 sums and 0 table totals worked out again."),
    ).toBeInTheDocument();
  });
});

describe("what was checked: dates, sums and sources", () => {
  it("names the working that could not be read", () => {
    expect(figureNotes({ dates: 4, sums: 2, tableTotals: 1, unread: 1 })).toEqual([
      "On this computer: 4 dates, 2 sums and 1 table total worked out again.",
      "1 sum was not checked, because the working could be read more than one way.",
    ]);
  });

  it("does not claim to have worked out what was not there", () => {
    expect(figureNotes({ dates: 0, sums: 0, tableTotals: 0, unread: 0 })).toEqual([
      "On this computer: no dates or sums were found to work out again.",
    ]);
  });

  it("says what became of the list of documents", () => {
    expect(sourceNotes(undefined)).toEqual([]);
    expect(sourceNotes({ status: "none", compared: 0, unread: 0 })[0]).toContain("no list");
    expect(sourceNotes({ status: "partial", compared: 0, unread: 0 })[0]).toContain("too long");
    expect(sourceNotes({ status: "read", compared: 3, unread: 2 })[0]).toMatch(
      /3 listed documents compared with the text\. 2 sources were not compared/,
    );
  });
});
