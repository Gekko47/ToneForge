import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { placeOf, type TaskPaneDestination } from "../../src/taskpane/routes";

/**
 * Pages load lazily, and Fluent generates styles on first mount. Full review
 * alone can take 5 seconds when it is first, so this is the suite's own wait (`tests/setupDom.ts`).
 */
export const LAZY_PAGE = { timeout: 20_000 } as const;

/** The page's own body, not the header, which arrives before it. */
export const PAGE_BODY: Readonly<Record<TaskPaneDestination, string>> = {
  workspace: '[data-page="workspace"]',
  review: '[data-page="workspace"]',
  tone: '[data-page="tone"]',
  consistency: '[data-page="workspace"]',
  "semantic-review": '[data-page="semantic-review"]',
  profile: '[data-page="profile"]',
  "semantic-style": '[data-page="semantic-style"]',
  "governance-policy": '[data-page="governance-policy"]',
  "llm-settings": '[data-page="llm-settings"]',
  "general-settings": '[data-page="general-settings"]',
  troubleshooting: '[data-page="debugging"]',
};

/** Wait for the place with this title, which every page shows in its one `h1`. */
export async function findPlace(name: string): Promise<HTMLElement> {
  return screen.findByRole("heading", { level: 1, name }, LAZY_PAGE);
}

/** Go there as a person does: the menu for the place, then its tab. */
export async function openDestination(key: TaskPaneDestination): Promise<void> {
  const place = placeOf(key);
  await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
  const menu = screen.getByRole("navigation", { name: "Task pane navigation" });
  await userEvent.click(within(menu).getByRole("button", { name: place.label }));
  const route = place.routes.find((entry) => entry.key === key);
  if (route === undefined || route === place.routes[0]) return;
  // Full review adds a count to its tab names.
  const name = new RegExp(`^${route.label}`);
  await userEvent.click(await screen.findByRole("tab", { name }, LAZY_PAGE));
}
