import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoHome, findHome } from "../../../helpers/homePage";
// A type-only namespace import, not an inline `import()` annotation: the lint
// rule forbids the latter, and the type is erased at build time so the hoisted
// `vi.mock` factory below still sees a clean module scope.
import type * as PersistenceModule from "../../../../src/core/state/persistence";

/**
 * First run reports; it does not lock.
 *
 * The pane used to return a `NoProfileSetup` component whose `navigate` collapsed
 * every destination except Settings, Troubleshooting, and home back to home —
 * where home *was* the profile editor. The header's Semantic, Consistency, and
 * Governance Policy items were therefore visible and inert, and the only way to
 * read the AI consent, change the theme, or inspect Troubleshooting was to create
 * a profile first. A user whose document was too short to sample had no way to
 * create the blank profile that would unblock them at all.
 *
 * The prerequisite itself is unchanged and still enforced: scanning and applying
 * need a deterministic profile. What changed is that the answer to "may I leave
 * this page" is no longer "no".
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
    return <div>Profile setup editor</div>;
  },
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";
import { TASKPANE_DESTINATIONS } from "../../../../src/taskpane/routes";
import {
  consumeTaskpaneTarget,
  setTaskpaneTarget,
  type TaskpaneTarget,
} from "../../../../src/shared/office/taskpaneNavigation";

/**
 * How long to wait for a lazily imported page.
 *
 * Every destination renders behind a `Suspense` fallback, so the first paint is
 * a "Loading..." element and the page arrives on a later tick. Testing Library
 * defaults to one second, which is enough in a plain run and not enough under
 * the coverage instrumentation the verification graph also runs. Settings is the
 * heaviest of them and was the one to fail. One test failing only in the
 * instrumented run is a flaky test, not a passing one, so the wait is stated once
 * here rather than tuned per assertion.
 */
const LAZY_PAGE = { timeout: 5000 } as const;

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

describe(
  "Dashboard first-run state",
  () => {
    async function openDestination(label: string): Promise<void> {
      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      const navigation = screen.getByRole("navigation", { name: "Task pane navigation" });
      await userEvent.click(within(navigation).getByRole("button", { name: label }));
    }
    beforeEach(() => {
      window.localStorage.clear();
      consumeTaskpaneTarget();
    });

    it("renders the Home command centre instead of locking the pane", async () => {
      render(<PaneRouter />);

      // The Home command centre, not a wall.
      await findHome();
      // The label repeats in the row: once as its name, once as the page it
      // names, beside the control button.
      expect(screen.getAllByText("Style profile").length).toBeGreaterThan(0);
      expect(screen.queryByText("Tone profile")).toBeNull();
      expect(screen.queryByText("AI provider")).toBeNull();
      // The remedy names the control it lands on, not the act of setting up.
      expect(
        screen.getByRole("button", { name: "Add a profile: Style profile" }),
      ).toBeInTheDocument();
    });

    it("keeps navigation available before a profile exists", async () => {
      render(<PaneRouter />);
      await findHome();

      expect(screen.getByRole("button", { name: "Open navigation" })).toBeInTheDocument();
    });

    it("reaches LLM Settings from the first-run state", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "AI providers and features" }));

      expect(
        await screen.findByRole("heading", { name: "AI providers and features" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("reaches General Settings from the first-run state", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "General Settings" }));

      expect(
        await screen.findByRole("heading", { name: "General Settings" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    /**
     * The regression this whole change exists for. The old behaviour redirected
     * this click back to the profile editor, which is indistinguishable from the
     * navigation item being broken.
     */
    it("reaches a destination that does not need a profile", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Troubleshooting" }));

      expect(
        await screen.findByRole("heading", { name: "Troubleshooting" }, LAZY_PAGE),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole("heading", { name: "Troubleshooting" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("reaches the profile editor from the navigation drawer", async () => {
      render(<PaneRouter />);
      await findHome();

      await openDestination("Style profile");

      expect(await screen.findByText("Profile setup editor")).toBeInTheDocument();
    });

    /**
     * Every destination, not a list of the ones someone remembered.
     *
     * `PaneShellWithoutProfile` renders a branch per destination and falls through to
     * Home for anything it has no branch for. `review` and `semantic-review` had
     * none, so choosing either — or arriving on Semantic Review and pressing Back —
     * landed on the setup checklist, which is indistinguishable from the press doing
     * nothing. It was reported from a real Word as the two pages "stuck showing what
     * the home page shows".
     *
     * Enumerated from `TASKPANE_DESTINATIONS` rather than written out here, so a
     * destination added to the drawer without a branch fails this test the day it is
     * added. A hand-written list would have gone stale in exactly the way the routing
     * did: correct when written, and quietly wrong after the next addition.
     *
     * `landing` is excluded because Home is the destination that legitimately is
     * Home.
     */
    it.each(
      TASKPANE_DESTINATIONS.filter(({ key }) => key !== "landing").map(({ key, label }) => ({
        key,
        label,
      })),
    )("renders its own page for $label with no profile", async ({ label }) => {
      render(<PaneRouter />);
      await findHome();

      await openDestination(label);

      await waitFor(() => expectNoHome(), LAZY_PAGE);
    });

    it("reaches Review selection, which needs no deterministic profile at all", async () => {
      render(<PaneRouter />);
      await findHome();

      await openDestination("Review selection");

      expect(
        await screen.findByRole("heading", { name: "Review selection" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("reaches Style and runs document-only checks with no profile", async () => {
      /*
       * Zero-setup Style (Batch 13): the no-profile Style destination opens the
       * shared workspace on its Style lens, runs the profile-free checks and
       * names the control that adds house-style checks. It is the only owner of
       * that surface; the retired DocumentOnlyStyle page is not rendered.
       */
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Style" }));

      expect(await screen.findByRole("heading", { name: "Style" }, LAZY_PAGE)).toBeInTheDocument();
      expect(
        // One strip, first that applies: limited coverage outranks the profile note.
        await screen.findByText(/Style did not check everything/, {}, LAZY_PAGE),
      ).toBeInTheDocument();
      expect(document.querySelectorAll('[data-page="workspace"]').length).toBe(1);
      expect(document.querySelector('[data-page="review"]')).toBeNull();
      expect(document.querySelector('[data-page="consistency"]')).toBeNull();
      expect(screen.queryByRole("heading", { name: "Style checks" })).toBeNull();
    });

    it("offers a direct profile remedy from Governance", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Governance" }));

      expect(
        await screen.findByRole("heading", { name: "No governance policy yet" }, LAZY_PAGE),
      ).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Open Deterministic Style" }));

      expect(await screen.findByText("Profile setup editor")).toBeInTheDocument();
    });

    it("returns from Review selection to Home", async () => {
      /*
       * The parent map (ADR-0137). The breadcrumb on the selection page reads
       * "Back to Home" and lands on Home.
       */
      render(<PaneRouter />);
      await findHome();

      await openDestination("Review selection");
      await userEvent.click(await screen.findByRole("button", { name: "Back to Home" }, LAZY_PAGE));

      await findHome();
    });

    it("returns from Tone profile to Review selection, not to Home", async () => {
      /*
       * The one page whose parent is not Home. Its breadcrumb reads "Back to
       * Review selection" and must land there.
       */
      render(<PaneRouter />);
      await findHome();

      await openDestination("Tone profile");
      await userEvent.click(
        await screen.findByRole("button", { name: "Back to Review selection" }, LAZY_PAGE),
      );

      expect(
        await screen.findByRole("heading", { name: "Review selection" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("returns from AI providers and features to the page it was opened from", async () => {
      /*
       * A settings page has no single parent, so its breadcrumb returns to the
       * page the user was on when they opened it — Governance, here.
       */
      render(<PaneRouter />);
      await findHome();

      await openDestination("Governance");
      expect(
        await screen.findByRole("heading", { name: "Governance" }, LAZY_PAGE),
      ).toBeInTheDocument();

      await openDestination("AI providers and features");
      await userEvent.click(
        await screen.findByRole("button", { name: "Back to Governance" }, LAZY_PAGE),
      );

      expect(
        await screen.findByRole("heading", { name: "Governance" }, LAZY_PAGE),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole("heading", { name: "Governance" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("does not claim style review is ready when its profile is missing", async () => {
      render(<PaneRouter />);
      await findHome();

      expect(
        screen.getByText("Style checks consistency only until a style profile exists."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Style review is ready/)).not.toBeInTheDocument();
    });

    it.each([
      { target: "review" as TaskpaneTarget, heading: "Style" },
      { target: "findings" as TaskpaneTarget, heading: "Style" },
      { target: "semantic-review" as TaskpaneTarget, heading: "Review selection" },
      { target: "debugging" as TaskpaneTarget, heading: "Troubleshooting" },
    ])("honours a $target arrival instruction with no profile", async ({ target, heading }) => {
      setTaskpaneTarget(target);
      render(<PaneRouter />);

      expect(await screen.findByRole("heading", { name: heading }, LAZY_PAGE)).toBeInTheDocument();
      expect(consumeTaskpaneTarget()).toBeNull();
    });

    it("drops a consumed arrival instruction so it cannot replay after a remount", async () => {
      setTaskpaneTarget("debugging");
      const first = render(<PaneRouter />);
      expect(
        await screen.findByRole("heading", { name: "Troubleshooting" }, LAZY_PAGE),
      ).toBeInTheDocument();
      first.unmount();

      render(<PaneRouter />);
      await findHome();
    });

    it("delivers an instruction that arrives while the no-profile pane is open", async () => {
      render(<PaneRouter />);
      await findHome();

      setTaskpaneTarget("debugging");
      window.dispatchEvent(
        new StorageEvent("storage", { key: "ToneForge.TaskpaneNavigation", newValue: "{}" }),
      );

      expect(
        await screen.findByRole("heading", { name: "Troubleshooting" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("opens Substance in the no-profile workspace lens instead of the legacy page", async () => {
      render(<PaneRouter />);
      await findHome();

      await openDestination("Substance");

      expect(
        await screen.findByRole("heading", { level: 1, name: "Substance" }, LAZY_PAGE),
      ).toBeInTheDocument();
      expect(await screen.findByRole("region", { name: "AI run panel" })).toBeInTheDocument();
      expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
      expect(document.querySelector('[data-page="consistency"]')).toBeNull();
      expect(screen.getByRole("tab", { name: /^Substance/ })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      // The Style lens is filtered out on Substance: document-only Style findings
      // are not shown in this column.
      expect(screen.queryByText(/This date is ambiguous/)).toBeNull();
    });

    it("keeps a persistent shell live region and announces no-profile route changes", async () => {
      render(<PaneRouter />);
      await findHome();

      const region = document.querySelector('[data-shell-announcement="true"]');
      expect(region).not.toBeNull();
      expect(region).toHaveAttribute("role", "status");
      expect(region).toHaveAttribute("aria-live", "polite");

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Troubleshooting" }));
      await screen.findByRole("heading", { name: "Troubleshooting" }, LAZY_PAGE);

      await waitFor(
        () =>
          expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
            "Troubleshooting",
          ),
        { timeout: 3000 },
      );
    });
  },
  SUITE_TIMEOUT,
);
