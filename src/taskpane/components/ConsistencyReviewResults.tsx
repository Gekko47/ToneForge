/**
 * ConsistencyReviewResults — the engine's report, shown as-is.
 *
 * The design rule is that this component may not make the report look better
 * than it is. Concretely:
 *
 * - Coverage is rendered first and unconditionally, including when the result is
 *   empty. "No problems found" over a document that was only partly examined is
 *   a false reassurance, so the limitation sits above the findings, not below.
 * - Every issue shows both statements it compared, side by side. A user cannot
 *   judge a cross-report claim without seeing what was actually compared, and the
 *   model supplied the verdict, not the user.
 * - Confidence is shown as a number. Consistency findings are advisory-only: the
 *   engine never names a faulty side or proposes replacement text, so every issue
 *   is labelled advisory and never changes the document.
 * - `usedModel: false` is stated, not hidden. That run had no model judgement in
 *   it and the user is entitled to know.
 * - Repeats are collapsed, and the count of what was collapsed is stated. The
 *   cross-section checks pair statements by shared vocabulary, so one real drift
 *   between two sections arrives many times over; a list of nine rows about one
 *   disagreement reads as nine problems, and a count of nine is a claim about the
 *   document that is not true.
 * - A conflict the engine could not place in this document says so. An empty
 *   location line looks like a rendering fault, and a reader who cannot tell the
 *   difference will assume the finding is located at the top of the file.
 *
 * Each conflict renders through `FindingDetail`, the same body Document
 * Governance uses. That is what makes the two surfaces one format rather than
 * two that happen to agree today: the header, the location line, and the
 * Go to text / Review / Ignore actions are the same components, so a conflict
 * found by an AI review can be navigated to and reviewed like any other finding.
 */

import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { useOptionalShellAnnouncement } from "../shell/announcementContext";
import {
  collapsedCount,
  groupConsistencyIssues,
  toFinding,
  type ConsistencyIssueGroup,
  type ConsistencyReport,
} from "../../analysis/consistency";
import FindingDetail from "./FindingDetail";
import { DisclosurePanel } from "./common";

const useDetailRegionStyles = makeStyles({
  root: {
    margin: `${tokens.spacingVerticalXS} 0`,
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground2,
  },
});

export interface ConsistencyReviewResultsProps {
  report: ConsistencyReport;
  onDismiss: () => void;
}

const UNLOCATABLE_NOTE =
  "Cannot be located in the document; nothing to jump to. Statements above are what the engine saw.";
const LOCATABLE_NOTE = "Located in the document.";

/**
 * Why-confidence (original §33): the E-results behind the score, each tagged
 * with whether a proven fact or a model judgement produced it.
 *
 * Rendered from the issue's own provenance, never recomputed here. A reader who
 * asks "why 91%?" is asking which facets held and who decided them, and the
 * engine already recorded exactly that. The block is absent when the engine has
 * nothing to show, rather than an empty panel that implies it does.
 */
function WhyConfidence({
  rows,
  confidence,
}: {
  rows: NonNullable<ConsistencyIssueGroup["issues"][number]["whyConfidence"]>;
  confidence: number;
}): React.ReactNode {
  const styles = useDetailRegionStyles();
  return (
    <DisclosurePanel title={`Why ${Math.round(confidence * 100)}%?`} className={styles.root}>
      <ul>
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`}>
            <strong>{row.label}</strong>: {row.strength}
          </li>
        ))}
      </ul>
    </DisclosurePanel>
  );
}

/**
 * One collapsed conflict, rendered in the shared finding format.
 *
 * The identity is the group's first issue. A group's members are the same
 * comparison reported repeatedly, so they share a location whenever any of them
 * has one; `groupConsistencyIssues` already worked out whether the group as a
 * whole is locatable, and that is the fact being reported here.
 */
function ConflictCard({
  group,
  active,
  scrollRequest,
}: {
  group: ConsistencyIssueGroup;
  /** True for the conflict the stepper is on. Marks it, it does not hide it. */
  active: boolean;
  /**
   * Counts navigation requests. Zero until the stepper has been used, so
   * mounting the first card does not move the page.
   */
  scrollRequest: number;
}): React.ReactNode {
  const lead = group.issues[0];
  if (lead === undefined) return null;
  // A real uuid, not the group key: `FindingSchema` requires one, and the key is
  // not a uuid. The key stays the React identity, which is the thing that has to
  // be stable across re-renders.
  const finding = toFinding(lead, () => crypto.randomUUID());

  /*
   * Scroll into view, not re-render.
   *
   * Stepping exists so a user can move through a long report without scrolling
   * it by hand, so moving the stepper without moving the page would leave the
   * control claiming "contradiction 7 of 20" while contradiction 2 sits at the
   * top of the screen. `nearest` rather than `center`: it should move only when
   * the target is off screen, so a step within the viewport does not throw the
   * reader back to the top of a card they were part-way through.
   */
  const cardRef = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    /*
     * Only after a step. Scrolling on `active` alone also fired on mount, which
     * threw a reader who arrived at the results — or who had scrolled up to read
     * the coverage lines — back to the first card without being asked to move.
     */
    if (!active || scrollRequest === 0) return;
    /*
     * Guarded on the method existing, not on the ref. `scrollIntoView` is a
     * real DOM API that jsdom does not implement and that a host WebView may
     * lack, and an unguarded call here takes down the entire results pane —
     * every conflict, not just the one being stepped to. Scrolling is a
     * convenience; the position is still announced and the card is still
     * marked, so losing it degrades rather than breaks.
     */
    cardRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [active, scrollRequest]);

  return (
    <article
      className="tf-finding-card"
      aria-label={`Consistency issue: ${group.title}`}
      ref={cardRef}
      data-active={active ? "true" : undefined}
    >
      <FindingDetail
        finding={finding}
        // The Consistency surface keeps the full header: risk and the review
        // context are the information here, not noise, which is why this is a
        // variant rather than two components (UX-3a).
        variant="consistency"
        evidence={{
          left: lead.evidence.left,
          right: lead.evidence.right,
          sectionLeft: lead.evidence.sectionLeft,
          sectionRight: lead.evidence.sectionRight,
          repeats: group.issues.length - 1,
        }}
        locationNote={[
          group.locatable ? LOCATABLE_NOTE : UNLOCATABLE_NOTE,
          `Confidence: ${Math.round(
            Math.max(...group.issues.map((issue) => issue.confidence)) * 100,
          )}%`,
          "Advisory only: consistency findings are shown for review and never change the document.",
        ].join(" · ")}
      />
      {/*
        Why-confidence (original §33). The lead issue carries the E-results; a
        group's members are the same comparison reported repeatedly, so the
        facets are the same and one block describes them all.
      */}
      {lead.whyConfidence !== undefined && lead.whyConfidence.length > 0 ? (
        <WhyConfidence rows={lead.whyConfidence} confidence={lead.confidence} />
      ) : null}
    </article>
  );
}

function partialCoverageSummary(coverage: ConsistencyReport["coverage"]): string {
  const examined = `Partial review: all ${coverage.statementsConsidered} statements were examined`;
  if (coverage.blockOverflowSkipped > 0) {
    return `${examined}; ${coverage.blockOverflowSkipped} comparison(s) skipped by per-subject cap, so not a complete review.`;
  }
  const limitation = coverage.limitations.find((entry) => entry.trim().length > 0);
  if (limitation !== undefined) {
    return `${examined}; ${limitation} Not a complete review.`;
  }
  return `${examined}; not every comparison was made, so not a complete review.`;
}

export default function ConsistencyReviewResults({
  report,
  onDismiss,
}: ConsistencyReviewResultsProps): React.ReactNode {
  const { coverage, issues } = report;
  const groups = groupConsistencyIssues(issues);
  const collapsed = collapsedCount(groups);
  const announcement = useOptionalShellAnnouncement();

  /*
   * Stepping, and one announcement for it.
   *
   * `position` is the conflict the user is on, and `announced` is what the live
   * region says. They are separate because a burst of clicks would otherwise
   * update the region once per click and a screen reader would read three
   * positions for one gesture. The request counter means only the last click in
   * a burst has anything to say — the intermediate ones were never destinations,
   * and reporting them would report movement the user never asked to be told
   * about. The same rule the navigation guard applies to host moves.
   */
  const [position, setPosition] = React.useState(0);
  const requests = React.useRef(0);
  // What the live region says, and the request it was said for. Rendering only
  // when `announced.at === requests.current` is what makes a burst collapse to
  // its last click: React coalesces the three state updates into one render, and
  // only the final counter value reaches the DOM.
  const [announced, setAnnounced] = React.useState<{ at: number; index: number } | null>(null);
  /*
   * Navigation requests, for the scroll. State rather than the request counter
   * because the counter also moves on a new report, and a report arriving is not
   * the reader asking to be taken somewhere.
   */
  const [scrollRequests, setScrollRequests] = React.useState(0);

  // A new report is a new list. Keeping the old index would step into a
  // different conflict than the one the position count claims to be on.
  React.useEffect(() => {
    setPosition(0);
    requests.current += 1;
    setAnnounced(null);
    // A new list has nothing the reader asked to be scrolled to, so the first
    // card of a fresh report is reached by reading, not by being moved to.
    setScrollRequests(0);
  }, [report]);

  function step(delta: number): void {
    if (groups.length === 0) return;
    requests.current += 1;
    const next = (position + delta + groups.length) % groups.length;
    setPosition(next);
    setScrollRequests((count) => count + 1);
    setAnnounced({ at: requests.current, index: next });
    announcement?.announce(`Contradiction ${next + 1} of ${groups.length}`);
  }

  return (
    <section aria-label="Consistency review result">
      <h2>Consistency review result</h2>

      {/* Coverage first, and always. */}
      <div aria-label="Consistency review coverage">
        <p>
          {coverage.complete
            ? `Reviewed the whole document: ${coverage.statementsConsidered} statements, ${coverage.comparisonsMade} comparisons.`
            : // Every statement is indexed. The incomplete reason is only named
              // as the per-subject cap when that cap actually skipped a pair;
              // parse, budget, quarantine, and unresolved limits have their own
              // engine-provided sentences or fall back to neutral partial copy.
              partialCoverageSummary(coverage)}
        </p>
        <p className="tf-sub">
          {report.usedModel
            ? `${coverage.modelAdjudicated} candidate conflict(s) were judged by a language model.`
            : "No language model was used in this run. Only directly comparable differences were found."}
        </p>
        {coverage.limitations.map((limitation) => (
          <p key={limitation} role="alert">
            {limitation}
          </p>
        ))}
        <DisclosurePanel title="Checks performed">
          <ul>
            {Object.entries(coverage.perCheck)
              .sort(([left], [right]) => left.localeCompare(right))
              .map(([check, count]) => (
                <li key={check}>
                  {check}: {count} candidate(s)
                </li>
              ))}
          </ul>
        </DisclosurePanel>
      </div>

      <p>
        {groups.length === 1
          ? "1 possible contradiction"
          : `${groups.length} possible contradictions`}{" "}
        found.{" "}
        {collapsed > 0
          ? `${issues.length} reports collapsed into ${groups.length}, because the same pair of statements matched more than once.`
          : "Nothing has been changed in Word."}
      </p>
      {groups.length === 0 && (
        <p>
          No contradictions found in the reviewed part. Check the coverage above before trusting
          this.
        </p>
      )}

      {/*
        Stepping, in the same vocabulary as the findings list so the two
        surfaces read as one. Wrapping rather than clamping: a finding list that
        stops at the end leaves a user who overshot with no way forward except
        eleven clicks back, and these are conflicts to read, not pages to lose
        a place in.
      */}
      {groups.length > 0 && (
        <nav className="tf-finding-actions" aria-label="Consistency issue navigation">
          <Button
            onClick={() => step(-1)}
            aria-label={`Previous contradiction, at ${position + 1} of ${groups.length}`}
          >
            Previous contradiction
          </Button>
          <Button
            onClick={() => step(1)}
            aria-label={`Next contradiction, at ${position + 1} of ${groups.length}`}
          >
            Next contradiction
          </Button>
          {/*
            One element, doing both jobs: showing where you are, and announcing
            that you moved. Splitting them was the wrong instinct — two elements
            each holding the count means two things to keep in step and two
            counts on screen.

            `announced` is null until the first step, and falls back to
            `position` so the count is visible on first render rather than
            appearing only once the user moves. A live region populated at
            insertion is not announced by a screen reader — only subsequent
            mutations are — so this speaks on arrival, not on mount. After a
            step the two are the same index, and on a burst only the last click's
            counter reaches the DOM, which is what collapses three announcements
            into one.
          */}
          <span className="tf-sub">
            {`Contradiction ${(announced?.index ?? position) + 1} of ${groups.length}`}
          </span>
        </nav>
      )}

      {groups.map((group, index) => (
        <ConflictCard
          key={group.key}
          group={group}
          active={index === position}
          scrollRequest={scrollRequests}
        />
      ))}

      {/*
       * There is deliberately no "Review in Findings" button here.
       *
       * It used to bridge these contradictions into the ordinary Findings list,
       * which put an inter-document judgement among the document's own style
       * deviations: same card, same Approve action, same count in the toolbar.
       * A reader had no way to tell which items a rule found and which a model
       * inferred by comparing two distant statements, and a count that mixed
       * them overstated how much of the document the deterministic rules had
       * actually checked. The two products stay on separate pages, each with its
       * own coverage statement, which is the only arrangement where the number
       * beside the list means what it says.
       */}
      <div className="tf-inline-row">
        <Button onClick={onDismiss}>Dismiss</Button>
      </div>
    </section>
  );
}
