import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadState } from "../../../src/core/state/persistence";
import ProfilePage from "../../../src/taskpane/profile/ProfilePage";
import { createExpertReportProfile } from "../../../src/core/domain/expertReportProfile";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { createAndUse } from "../../../src/taskpane/profile/profileActions";
import { LlmConnectionSettings } from "../../../src/taskpane/components/LlmConnectionSettings";
import { PaneHeader } from "../../../src/taskpane/shell/PaneHeader";
import { renderWithFluent, resetGriffelStyles } from "../../helpers/fluentV9";

/**
 * Heading order is a document-outline property, not a visual one.
 *
 * The regression this guards: a page rendered h3s with no h2 between them
 * (`LlmSettings` role cards, the profile page) and a card
 * title rendered as a plain `Text` rather than a heading. jsdom can assert the
 * element sequence even though it computes no pixels.
 */
function expectNoSkippedHeadingLevels(): void {
  const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"));
  expect(headings.length).toBeGreaterThan(0);
  const levels = headings.map((heading) => Number(heading.tagName.slice(1)));
  expect(levels[0]).toBe(1);
  levels.forEach((current, index) => {
    if (index === 0) return;
    const previous = levels[index - 1] ?? 1;
    expect(
      current,
      `${headings[index]?.textContent ?? "heading"} jumps from h${previous} to h${current}`,
    ).toBeLessThanOrEqual(previous + 1);
  });
}

describe("pane heading order", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("LLM Settings does not skip from the page h1 to role card h3s", () => {
    renderWithFluent(
      <>
        <PaneHeader title="LLM Settings" />
        <LlmConnectionSettings state={loadState()} onStateChange={vi.fn()} />
      </>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "AI connection" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "What may be sent" })).toBeInTheDocument();
    expectNoSkippedHeadingLevels();
    resetGriffelStyles();
  });

  it.each([false, true])("Profile starts with an h2 (with a profile: %s)", (saved) => {
    window.localStorage.clear();
    if (saved) createAndUse("House", createExpertReportProfile());
    __resetPersistedStore();
    renderWithFluent(
      <>
        <PaneHeader title="Profile" />
        <ProfilePage
          tab="style"
          onOpenSettings={vi.fn()}
          onOpenStyle={vi.fn()}
          notice={null}
          onNotice={vi.fn()}
        />
      </>,
    );
    const first = saved ? "Words" : "Add a profile";
    expect(screen.getByRole("heading", { level: 2, name: first })).toBeInTheDocument();
    expectNoSkippedHeadingLevels();
    resetGriffelStyles();
  });
});
