import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LAZY_PAGE, PAGE_BODY, findPlace, openDestination } from "../../../helpers/places";
// A type-only namespace import, not an inline `import()` annotation: the lint
// rule forbids the latter, and the type is erased at build time so the hoisted
// `vi.mock` factory below still sees a clean module scope.
import type * as PersistenceModule from "../../../../src/core/state/persistence";

/**
 * First run locks nothing. Every place opens with no profile, and Full review checks the
 * document against itself straight away.
 */
vi.mock("../../../../src/core/state/persistence", async (importOriginal) => {
  const actual = await importOriginal<typeof PersistenceModule>();
  return {
    ...actual,
    loadState: vi.fn(() => ({
      ...actual.loadState(),
      activeProfileId: null,
      activeSemanticProfileId: null,
      settings: { llmProvider: "mock", openAiCredentialMode: "broker", semanticOptIn: false },
    })),
  };
});

vi.mock("../../../../src/taskpane/pages/DeterministicStyle", () => ({
  default: function ProfileSetup(): React.ReactNode {
    return <div data-page="profile">Profile setup editor</div>;
  },
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";
import { FIRST_RUN_TIP } from "../../../../src/taskpane/components/FirstRunTips";
import {
  TASKPANE_DESTINATIONS,
  placeLabel,
  placeOf,
  type TaskPaneDestination,
} from "../../../../src/taskpane/routes";
import {
  consumeTaskpaneTarget,
  setTaskpaneTarget,
  type TaskpaneTarget,
} from "../../../../src/shared/office/taskpaneNavigation";

/**
 * The whole-test budget, not just the final assertion.
 *
 * Each case mounts the full pane under the Fluent v9 provider, which generates
 * its Griffel styles on mount, then drives two `userEvent` clicks before the
 * lazy page resolves. Under the parallel load of the full suite that work can
 * exceed Vitest's 5 s default even though the same case finishes in ~2 s alone.
 * The budget is raised for the suite rather than per case, for the same reason
 * `LAZY_PAGE` is stated once: a case that passes only in isolation is flaky.
 */
const SUITE_TIMEOUT = 15000;

/** Full review's tabs name a lens rather than a route, so they are checked by its own tests. */
const TABBED = new Set(
  TASKPANE_DESTINATIONS.map(({ key }) => key).filter((key) =>
    ["profile", "settings"].includes(placeOf(key).key),
  ),
);

describe(
  "the pane with no profile",
  () => {
    beforeEach(() => {
      window.localStorage.clear();
      consumeTaskpaneTarget();
    });

    it("opens on Full review, with one line of help and a way to add a profile", async () => {
      render(<PaneRouter />);

      await findPlace("Full review");
      expect(await screen.findByText(FIRST_RUN_TIP)).toBeInTheDocument();
      // Optional setup is offered, never reported as a fault.
      expect(screen.queryByText(/incomplete/i)).toBeNull();

      await userEvent.click(screen.getAllByRole("button", { name: "Add a profile" })[0]!);
      expect(await screen.findByText("Profile setup editor")).toBeInTheDocument();
    });

    /**
     * Every destination, not a list someone remembered. Two pages once had no branch and
     * showed the first page instead, which looks the same as a press doing nothing.
     */
    it.each(TASKPANE_DESTINATIONS)("opens $key with no profile", async ({ key }) => {
      render(<PaneRouter />);

      await openDestination(key);

      await waitFor(() => expect(document.querySelector(PAGE_BODY[key])).not.toBeNull(), LAZY_PAGE);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(placeLabel(key));
      if (TABBED.has(key)) {
        expect(screen.getByRole("tab", { selected: true })).toHaveAttribute("value", key);
      }
    });

    it("offers a profile from Protection", async () => {
      render(<PaneRouter />);
      await openDestination("governance-policy");

      await screen.findByRole("heading", { name: "No profile yet" }, LAZY_PAGE);
      await userEvent.click(screen.getByRole("button", { name: "Add a profile" }));

      expect(await screen.findByText("Profile setup editor")).toBeInTheDocument();
    });

    it("goes back to the page a profile or setting was opened from", async () => {
      render(<PaneRouter />);
      await openDestination("semantic-review");
      expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();

      await openDestination("governance-policy");
      await openDestination("llm-settings");
      await userEvent.click(await screen.findByRole("button", { name: "Back to Profile" }));
      expect(await screen.findByRole("tab", { name: "Protection" })).toHaveAttribute(
        "aria-selected",
        "true",
      );

      await userEvent.click(await screen.findByRole("button", { name: "Back to Selection" }));
      await findPlace("Selection");
      expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
    });

    it.each<{ target: TaskpaneTarget; page: TaskPaneDestination }>([
      { target: "review", page: "workspace" },
      { target: "findings", page: "workspace" },
      { target: "semantic-review", page: "semantic-review" },
      { target: "debugging", page: "troubleshooting" },
    ])("honours a $target arrival instruction", async ({ target, page }) => {
      setTaskpaneTarget(target);
      render(<PaneRouter />);

      await waitFor(
        () => expect(document.querySelector(PAGE_BODY[page])).not.toBeNull(),
        LAZY_PAGE,
      );
      expect(consumeTaskpaneTarget()).toBeNull();
    });

    it("drops a consumed arrival instruction so it cannot replay after a remount", async () => {
      setTaskpaneTarget("debugging");
      const first = render(<PaneRouter />);
      await findPlace("Settings");
      first.unmount();

      render(<PaneRouter />);
      await findPlace("Full review");
    });

    it("delivers an instruction that arrives while the pane is open", async () => {
      render(<PaneRouter />);
      await findPlace("Full review");

      setTaskpaneTarget("debugging");
      window.dispatchEvent(
        new StorageEvent("storage", { key: "ToneForge.TaskpaneNavigation", newValue: "{}" }),
      );

      await findPlace("Settings");
    });

    it("opens Substance on its own tab, without the Style findings", async () => {
      render(<PaneRouter />);
      await openDestination("consistency");

      expect(await screen.findByRole("region", { name: "AI run panel" })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /^Substance/ })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(screen.queryByText(/could be read day first/)).toBeNull();
    });

    it("keeps one shell live region and speaks the place and the tab", async () => {
      render(<PaneRouter />);

      const region = document.querySelector('[data-shell-announcement="true"]');
      expect(region).toHaveAttribute("role", "status");
      expect(region).toHaveAttribute("aria-live", "polite");

      await openDestination("troubleshooting");

      await waitFor(() => expect(region).toHaveTextContent("Settings, Help"), { timeout: 3000 });
    });
  },
  SUITE_TIMEOUT,
);
