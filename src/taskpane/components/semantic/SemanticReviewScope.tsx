import React from "react";
import { Button } from "@fluentui/react-components";
import type { SelectionScope } from "../../../word/selectionScope";
import type { SemanticGate } from "../../semantic/gates";

/**
 * What the pane knows about the user's selection, and the control that reads it.
 *
 * **This is the whole of §19's selection-aware surface.** The specification asks
 * for a card that shows the selected text and its word count with a Review button
 * beside it, that never sends text when the selection changes, and never runs a
 * review on its own. All three are structural here: nothing in this component
 * sends anything, the review button's handler belongs to the page, and the page
 * only calls the provider from an explicit click.
 *
 * The gate is passed in rather than computed here, because `taskpane/semantic/gates`
 * is the single source for it and a second decision inside a component is how the
 * button and the sentence beside it came to disagree in the old tab.
 */
export interface SemanticReviewScopeProps {
  scope: SelectionScope | null;
  /**
   * Whether the host fires selection events and the pane is following them.
   *
   * Stated rather than implied, because "the pane did not update when I clicked
   * elsewhere" is indistinguishable from a frozen pane unless the page says it is
   * listening.
   */
  tracking: boolean;
  /** Why nothing is held, when the read succeeded and found nothing. */
  emptyReason: string | null;
  /** Why a read is impossible on this host, which is a different sentence. */
  unavailableReason: string | null;
  /** True between a click and the review that follows it. */
  reviewing: boolean;
  /** The gate for the review button, and for reading a selection. */
  reviewGate: SemanticGate;
  readGate: SemanticGate;
  onReadSelection: () => void;
  onReview: () => void;
  onOpenSettings: () => void;
  onOpenSemanticStyle: () => void;
}

export default function SemanticReviewScope({
  scope,
  tracking,
  emptyReason,
  unavailableReason,
  reviewing,
  reviewGate,
  readGate,
  onReadSelection,
  onReview,
  onOpenSettings,
  onOpenSemanticStyle,
}: SemanticReviewScopeProps): React.ReactNode {
  const reviewBlocker =
    !reviewGate.allowed && reviewGate.blocker !== null ? reviewGate.blocker : null;

  return (
    <section aria-labelledby="tf-semantic-scope">
      <h2 id="tf-semantic-scope">Selection</h2>

      {scope === null ? (
        <p className="tf-sub">
          {unavailableReason ?? emptyReason ?? "Select the paragraph or text you want reviewed."}
        </p>
      ) : (
        <>
          <blockquote className="tf-evidence-quote">
            <p>{scope.anchor.selectedText}</p>
          </blockquote>
          <p className="tf-sub">
            {scope.wordCount} {scope.wordCount === 1 ? "word" : "words"}
            {/*
              Which text this is, because a caret review is a judgement made for
              the user. They clicked once to place the cursor and ToneForge chose
              the paragraph; saying "48 words" alone would let them believe they
              had selected it.
            */}
            {scope.source === "caret-paragraph" && " · cursor paragraph, not your selection"}
            {/*
              How far the anchor could be verified, stated rather than implied.

              A host that names its paragraphs gives a target that can be re-found
              by identity; one that does not leaves offsets plus the captured text,
              which is still safe — the adapter compares that text against the live
              document before writing — but is a weaker claim and Troubleshooting
              reports it as unverified.
            */}
            {scope.verification === "offsets-and-text" &&
              " · paragraph unnamed by host; target held by text"}
            {scope.coversWholeParagraph && " · whole paragraph"}
          </p>
        </>
      )}

      {/*
        The blocker, above the controls it explains.

        Rendered only when something is actually blocked, and never in a live
        region: it is present on mount, and a region that speaks the pane's opening
        state before the user has done anything is noise (ADR-0062). A disabled
        control can be neither hovered nor focused, so each one it explains points
        at this paragraph with aria-describedby rather than hiding the reason in a
        tooltip.
      */}
      {reviewBlocker !== null && (
        <p id="tf-semantic-review-blocker" className="tf-debug-warning">
          {reviewBlocker}
          {reviewGate.remedy?.destination === "llm-settings" && (
            <>
              {" "}
              <Button appearance="subtle" onClick={onOpenSettings}>
                {reviewGate.remedy.label}
              </Button>
            </>
          )}
          {reviewGate.remedy?.destination === "semantic-style" && (
            <>
              {" "}
              <Button appearance="subtle" onClick={onOpenSemanticStyle}>
                {reviewGate.remedy.label}
              </Button>
            </>
          )}
        </p>
      )}

      <div className="tf-actions">
        <Button
          onClick={onReadSelection}
          disabled={!readGate.allowed}
          aria-describedby={
            reviewBlocker !== null && !readGate.allowed ? "tf-semantic-review-blocker" : undefined
          }
        >
          Use current selection
        </Button>
        <Button
          appearance="primary"
          onClick={onReview}
          disabled={!reviewGate.allowed || reviewing}
          aria-describedby={
            reviewBlocker !== null && (!reviewGate.allowed || reviewing)
              ? "tf-semantic-review-blocker"
              : undefined
          }
        >
          {reviewing ? "Reviewing…" : "Review selection"}
        </Button>
      </div>

      <p className="tf-sub" data-testid="tf-semantic-tracking">
        {tracking
          ? "Follows the cursor; click a paragraph to read it."
          : "This Word build does not report cursor movement; press Use current selection."}
      </p>
    </section>
  );
}
