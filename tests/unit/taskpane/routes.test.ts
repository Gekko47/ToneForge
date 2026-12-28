import { describe, expect, it } from "vitest";
import {
  PLACES,
  TASKPANE_DESTINATIONS,
  isStartingPlace,
  placeLabel,
  placeOf,
  routeLabel,
} from "../../../src/taskpane/routes";
import { visit } from "../../../src/taskpane/usePageNavigation";

describe("places", () => {
  it("offers four places, with their tabs", () => {
    expect(PLACES.map(({ label, routes }) => [label, routes.map((route) => route.label)])).toEqual([
      ["Full review", ["All", "Style", "Tone", "Substance"]],
      ["Selection", ["Selection"]],
      ["Profile", ["Style", "Tone", "Protection"]],
      ["Settings", ["AI", "General", "Help"]],
    ]);
  });

  it("puts every destination in exactly one place", () => {
    const keys = TASKPANE_DESTINATIONS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(placeOf(key).routes.map((route) => route.key)).toContain(key);
    }
  });

  it("titles a page by its place and speaks the tab as well", () => {
    expect(placeLabel("semantic-style")).toBe("Profile");
    expect(routeLabel("semantic-style")).toBe("Profile, Tone");
    expect(routeLabel("profile")).toBe("Profile");
    expect(routeLabel("consistency")).toBe("Full review, Substance");
    expect(routeLabel("semantic-review")).toBe("Selection");
  });

  it("starts work in the two reviews only", () => {
    const starts = TASKPANE_DESTINATIONS.filter(({ key }) => isStartingPlace(key));
    expect(new Set(starts.map(({ key }) => placeOf(key).key))).toEqual(
      new Set(["full-review", "selection"]),
    );
  });
});

describe("the way back", () => {
  const start = { page: "review", from: [] } as const;

  it("returns to the review a profile was opened from, whichever tab is open", () => {
    const profile = visit(start, "profile");
    expect(profile).toEqual({ page: "profile", from: ["review"] });
    expect(visit(profile, "governance-policy").from).toEqual(["review"]);
  });

  it("goes back one place at a time", () => {
    const settings = visit(visit(start, "semantic-style"), "llm-settings");
    expect(settings.from).toEqual(["review", "semantic-style"]);
    // Choosing Profile again undoes the step. It does not add one.
    expect(visit(settings, "profile")).toEqual({ page: "profile", from: ["review"] });
  });

  it("starts again at a review", () => {
    expect(visit(visit(start, "llm-settings"), "semantic-review")).toEqual({
      page: "semantic-review",
      from: [],
    });
  });
});
