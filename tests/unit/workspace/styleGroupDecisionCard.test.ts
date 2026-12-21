import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import {
  buildStyleGroupItems,
  STYLE_GROUP_RESOLUTION_IDS,
  trackedOffConfirmation,
} from "../../../src/taskpane/workspace/presenters/styleGroupItems";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import ReviewItemCard from "../../../src/taskpane/workspace/components/ReviewItemCard";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import type { ResolutionOption } from "../../../src/taskpane/workspace/resolutions";
import { countUserEvents } from "../../helpers/journey";
import { occurrencesFor, option, reportWith, summary } from "../../fixtures/styleGroupFixtures";

const actions = () => ({
  applyChoice: vi.fn(),
  updateProfile: vi.fn(),
  goToOccurrence: vi.fn(),
  skipGroup: vi.fn(),
  ignoreGroup: vi.fn(),
  nextGroup: vi.fn(),
});

function renderCard(
  item: ReviewItem,
  props: {
    onResolution?: (item: ReviewItem, resolution: ResolutionOption) => void;
    oneClickConfirmation?: string | null;
  } = {},
) {
  return render(
    React.createElement(
      AnnouncementProvider,
      null,
      React.createElement(ReviewItemCard, {
        item,
        status: "open",
        expanded: true,
        onToggle: vi.fn(),
        onResolution: props.onResolution ?? vi.fn(),
        oneClickConfirmation: props.oneClickConfirmation ?? null,
      }),
    ),
  );
}

function safeGroup() {
  return summary({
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
}

describe("style group decision card behaviour", () => {
  it("applies a safe preselected group in one press", async () => {
    const group = safeGroup();
    const item = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      actions(),
    ).items[0]!;
    const onResolution = vi.fn();
    renderCard(item, { onResolution });
    const counter = countUserEvents();
    await counter.user.click(
      screen.getByRole("button", { name: "Change 1 occurrence to match your profile" }),
    );
    expect(onResolution).toHaveBeenCalledTimes(1);
    expect(onResolution.mock.calls[0]?.[1]?.id).toBe(
      `${STYLE_GROUP_RESOLUTION_IDS.optionPrefix}follow_profile`,
    );
    expect(counter.count).toBeLessThanOrEqual(1);
  });

  it("asks once before applying a one-click group when tracked editing is off", async () => {
    const group = safeGroup();
    const item = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      actions(),
    ).items[0]!;
    const onResolution = vi.fn();
    renderCard(item, { onResolution, oneClickConfirmation: trackedOffConfirmation(false) });
    const counter = countUserEvents();
    await counter.user.click(
      screen.getByRole("button", { name: "Change 1 occurrence to match your profile" }),
    );
    expect(onResolution).not.toHaveBeenCalled();
    expect(screen.getByText(/Tracked editing is off/)).toBeInTheDocument();
    expect(counter.count).toBe(1);
    await counter.user.click(screen.getByRole("button", { name: "Apply changes" }));
    expect(onResolution).toHaveBeenCalledTimes(1);
    expect(counter.count).toBeLessThanOrEqual(3);
    expect(trackedOffConfirmation(true)).toBeNull();
  });

  it("requires a choice for a group with nothing preselected and previews it", async () => {
    const group = summary();
    const item = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      actions(),
    ).items[0]!;
    const onResolution = vi.fn();
    renderCard(item, { onResolution });
    const apply = screen.getByRole("button", { name: "Apply" });
    expect(apply).toBeDisabled();
    expect(screen.getByText("Choose an option first.")).toBeInTheDocument();
    for (const resolution of item.resolutions.filter((entry) => entry.choice === true)) {
      expect(screen.getByRole("button", { name: resolution.label })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    }
    const counter = countUserEvents();
    await counter.user.click(
      screen.getByRole("button", { name: "Change 1 occurrence to match the document" }),
    );
    expect(await screen.findByRole("group", { name: "Preview" })).toBeInTheDocument();
    expect(screen.getByText(/Before: \u201c/)).toBeInTheDocument();
    expect(apply).toBeEnabled();
    await counter.user.click(apply);
    expect(onResolution).toHaveBeenCalledTimes(1);
    expect(counter.count).toBeLessThanOrEqual(3);
  });

  it("keeps reading order with the keyboard and lists choices before Apply", async () => {
    const group = summary();
    const item = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      actions(),
    ).items[0]!;
    renderCard(item);
    const labels = Array.from(
      within(screen.getByRole("group", { name: "Resolutions" })).getAllByRole("button"),
    ).map((button) => button.textContent);
    expect(labels[0]).toBe("Match your profile");
    expect(labels).toContain("Change 1 occurrence to match the document");
    expect(labels.indexOf("Change 1 occurrence to match the document")).toBeLessThan(
      labels.indexOf("Go to"),
    );
    expect(labels.indexOf("Go to")).toBeLessThan(labels.indexOf("Acknowledge and skip"));
    // The focusable order is the reading order.
    const focusable = Array.from(document.querySelectorAll<HTMLElement>("button, summary")).filter(
      (element) => element.tabIndex >= 0,
    );
    expect(focusable.map((element) => element.textContent).slice(0, 3)).toEqual([
      item.headline,
      "Match your profile",
      "Change 1 occurrence to match the document",
    ]);
  });
});
