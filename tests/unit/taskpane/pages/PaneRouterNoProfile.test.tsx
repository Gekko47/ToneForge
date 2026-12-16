import { render, screen, waitFor } from "@testing-library/react";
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

const COMPLETED_REPORT = {
  revision: "r1",
  issues: [],
  usedModel: false,
  coverage: {
    complete: true,
    limitations: [],
    unresolved: 0,
    decisionParseFailed: false,
  },
  startedAt: "2026-10-09T10:00:00.000Z",
  finishedAt: "2026-10-09T10:01:00.000Z",
};

vi.mock("../../../../src/taskpane/pages/ConsistencyReview", () => ({
  default: function NoProfileConsistency({
    result,
    onResult,
  }: {
    result: { revision: string } | null;
    onResult: (report: typeof COMPLETED_REPORT | null) => void;
  }): React.ReactNode {
    return (
      <div data-page="consistency">
        <button type="button" onClick={() => onResult(COMPLETED_REPORT)}>
          Complete consistency
        </button>
        <p>{result === null ? "No report" : `Report ${result.revision}`}</p>
      </div>
    );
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
    beforeEach(() => {
      window.localStorage.clear();
      consumeTaskpaneTarget();
    });

    it("renders the Home command centre instead of locking the pane", async () => {
      render(<PaneRouter />);

      // The Home command centre, not a wall.
      await findHome();
      expect(screen.getByText("Deterministic style profile")).toBeInTheDocument();
      expect(screen.getByText("Semantic style profile")).toBeInTheDocument();
      expect(screen.getByText("AI provider")).toBeInTheDocument();
      // The remedy names the control it lands on, not the act of setting up.
      expect(
        screen.getByRole("button", { name: "Save draft: Deterministic Style Profile" }),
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
      await userEvent.click(screen.getByRole("button", { name: "LLM Settings" }));

      expect(
        await screen.findByRole("heading", { name: "LLM Settings" }, LAZY_PAGE),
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

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Deterministic Style" }));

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

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: label }));

      await waitFor(() => expectNoHome(), LAZY_PAGE);
    });

    it("reaches Semantic Review, which needs no deterministic profile at all", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Semantic Review" }));

      expect(
        await screen.findByRole("heading", { name: "Semantic Review" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("reaches Deterministic Review and names the control that resolves the gap", async () => {
      /*
       * ADR-0069: a refusal names the control that resolves it. With no profile there
       * are no rules and no findings, so the honest page says that rather than
       * presenting an empty list as a clean document.
       */
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Deterministic Review" }));

      expect(
        await screen.findByRole("heading", { name: "Deterministic Review" }, LAZY_PAGE),
      ).toBeInTheDocument();
      expect(screen.getByText(/No deterministic style profile is active/)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Deterministic Style Profile" }),
      ).toBeInTheDocument();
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

    it("returns from Semantic Review to Home", async () => {
      /*
       * The parent map (ADR-0137). The breadcrumb on the semantic page reads
       * "Back to Home" and lands on Home; it used to read "Back to Deterministic
       * Review" and land on Home, which is the lie the map removes.
       */
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Semantic Review" }));
      await userEvent.click(await screen.findByRole("button", { name: "Back to Home" }, LAZY_PAGE));

      await findHome();
    });

    it("returns from Semantic Style to Semantic Review, not to Home", async () => {
      /*
       * The one page whose parent is not Home. Its breadcrumb reads "Back to
       * Semantic Review" and must land there; it used to read the same and land
       * wherever the shared `back` closure sent it.
       */
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Semantic Style" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Back to Semantic Review" }, LAZY_PAGE),
      );

      expect(
        await screen.findByRole("heading", { name: "Semantic Review" }, LAZY_PAGE),
      ).toBeInTheDocument();
    });

    it("returns from LLM Settings to the page it was opened from", async () => {
      /*
       * A settings page has no single parent, so its breadcrumb returns to the
       * page the user was on when they opened it — Governance, here.
       */
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Governance" }));
      expect(
        await screen.findByRole("heading", { name: "Governance" }, LAZY_PAGE),
      ).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(await screen.findByRole("button", { name: "LLM Settings" }, LAZY_PAGE));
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

    it("does not claim deterministic review is ready when its profile is missing", async () => {
      render(<PaneRouter />);
      await findHome();

      expect(
        screen.getByText(/Scanning this document and applying corrections are unavailable/),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Deterministic Review is ready/)).not.toBeInTheDocument();
    });

    it.each([
      { target: "review" as TaskpaneTarget, heading: "Deterministic Review" },
      { target: "findings" as TaskpaneTarget, heading: "Deterministic Review" },
      { target: "semantic-review" as TaskpaneTarget, heading: "Semantic Review" },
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

    it("retains and displays a consistency report in the no-profile shell", async () => {
      render(<PaneRouter />);
      await findHome();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Consistency Review" }));
      expect(await screen.findByText("No report", {}, LAZY_PAGE)).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Complete consistency" }));
      expect(screen.getByText("Report r1")).toBeInTheDocument();
      // The no-profile header reflects the completed report, matching the
      // profiled shell, instead of hardcoding "Not run yet".
      expect(screen.getByText("Last run")).toBeInTheDocument();
      expect(screen.getByText("Complete")).toBeInTheDocument();
      expect(screen.queryByText("Not run yet")).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Troubleshooting" }));
      expect(
        await screen.findByText(/consistency review carried a limit/i, {}, LAZY_PAGE),
      ).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Home" }));
      await findHome();
      // Home reads the retained report too, not a hardcoded "Not checked".
      expect(screen.getByText(/No presented inconsistencies/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Run consistency check" })).toBeNull();

      await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
      await userEvent.click(screen.getByRole("button", { name: "Consistency Review" }));

      expect(await screen.findByText("Report r1", {}, LAZY_PAGE)).toBeInTheDocument();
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
