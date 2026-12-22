import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { createProfileSnapshotRef } from "../../../../src/core/domain/profileSnapshot";
import { ProfileRecordSchema, type ProfileRecord } from "../../../../src/core/domain/ProfileRecord";

const mocks = vi.hoisted(() => ({ record: null as ProfileRecord | null }));

vi.mock("../../../../src/taskpane/activeGovernance", () => ({
  readActiveGovernanceContext: () => ({ record: mocks.record }),
}));

/*
 * The two children are stubbed to nothing. This test is about the frame the page
 * puts around them — the stage rail and where it says the record stands — and
 * mounting the real editor would make it a second, slower editor test.
 */
vi.mock("../../../../src/taskpane/components/ProfileEditor", () => ({ default: () => null }));
vi.mock("../../../../src/taskpane/components/ProfileRecordSection", () => ({
  default: () => null,
}));

import DeterministicStyle from "../../../../src/taskpane/pages/DeterministicStyle";

const NOW = "2026-10-20T09:00:00.000Z";

const BASE = createEmptyProfile("House", 1);

function published(revision: number) {
  const profile = createEmptyProfile("House", revision);
  return { revision, at: NOW, profile: createProfileSnapshotRef(BASE, profile) };
}

function record(overrides: Partial<ProfileRecord> = {}): ProfileRecord {
  return ProfileRecordSchema.parse({
    id: "3f1e6c1c-3f0a-4b0e-9c1e-000000000001",
    name: "House",
    draft: null,
    baseProfile: BASE,
    published: [],
    revisions: [],
    activePublishedRevision: null,
    nextRevision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

function stageLabels(): string[] {
  const rail = screen.getByRole("navigation", { name: "Stages" });
  return within(rail)
    .getAllByRole("listitem")
    .map((item) => item.textContent?.trim() ?? "");
}

describe("DeterministicStyle", () => {
  it("frames the page in the four profile stages, in order", () => {
    mocks.record = null;
    render(<DeterministicStyle onBack={vi.fn()} />);
    expect(stageLabels()).toEqual(["Create", "Draft", "Review", "Publish"]);
  });

  it("says a record with no draft is at Create", () => {
    mocks.record = null;
    render(<DeterministicStyle onBack={vi.fn()} />);
    expect(screen.getByText("Step 1 of 4: Create")).toBeTruthy();
  });

  it("says a profile with a first draft is at Draft, not Review", () => {
    mocks.record = record({ draft: createEmptyProfile("House", 1) });
    render(<DeterministicStyle onBack={vi.fn()} />);
    expect(screen.getByText("Step 2 of 4: Draft")).toBeTruthy();
  });

  it("says a draft newer than the published revision is at Review", () => {
    mocks.record = record({ draft: createEmptyProfile("House", 5), published: [published(4)] });
    render(<DeterministicStyle onBack={vi.fn()} />);
    expect(screen.getByText("Step 3 of 4: Review")).toBeTruthy();
  });

  it("says a published draft is at Publish", () => {
    mocks.record = record({
      draft: createEmptyProfile("House", 4),
      published: [published(4)],
      activePublishedRevision: 4,
    });
    render(<DeterministicStyle onBack={vi.fn()} />);
    expect(screen.getByText("Step 4 of 4: Publish")).toBeTruthy();
  });
});
