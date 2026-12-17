import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadState } from "../../../src/core/state/persistence";
import DeterministicStyle from "../../../src/taskpane/pages/DeterministicStyle";
import Home from "../../../src/taskpane/pages/Home";
import type { HomeState } from "../../../src/taskpane/pages/homeState";
import { LlmConnectionSettings } from "../../../src/taskpane/components/LlmConnectionSettings";
import { PaneHeader } from "../../../src/taskpane/shell/PaneHeader";
import { renderWithFluent, resetGriffelStyles } from "../../helpers/fluentV9";

/**
 * Heading order is a document-outline property, not a visual one.
 *
 * The regression this guards: a page rendered h3s with no h2 between them
 * (`LlmSettings` role cards, the no-record Deterministic Style page) and a card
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

function homeState(): HomeState {
  return {
    setup: {
      items: [
        {
          id: "deterministicProfile",
          label: "Deterministic style profile",
          ready: false,
          blocked: "Scanning is unavailable until a deterministic style profile exists.",
          destination: "profile",
          control: "Deterministic Style → Save draft",
        },
      ],
      complete: false,
      blocksScanning: true,
    },
    deterministic: null,
    semantic: null,
    consistency: null,
    activeDeterministicProfile: null,
    activeSemanticProfile: null,
  };
}

describe("pane heading order", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("Home places card titles and the setup card below its single h1", () => {
    renderWithFluent(
      <>
        <PaneHeader title="Home" />
        <Home state={homeState()} onNavigate={vi.fn()} />
      </>,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Deterministic Review" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Semantic Review" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Consistency Review" }),
    ).toBeInTheDocument();
    expectNoSkippedHeadingLevels();
    resetGriffelStyles();
  });

  it("LLM Settings does not skip from the page h1 to role card h3s", () => {
    renderWithFluent(
      <>
        <PaneHeader title="LLM Settings" />
        <LlmConnectionSettings state={loadState()} onStateChange={vi.fn()} />
      </>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Role connections" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Redaction and consent" }),
    ).toBeInTheDocument();
    expectNoSkippedHeadingLevels();
    resetGriffelStyles();
  });

  it("Deterministic Style with no saved record starts with an h2 section rather than an orphan h3", () => {
    renderWithFluent(
      <>
        <PaneHeader title="Deterministic Style" />
        <DeterministicStyle onBack={vi.fn()} />
      </>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Language" })).toBeInTheDocument();
    expectNoSkippedHeadingLevels();
    resetGriffelStyles();
  });
});
