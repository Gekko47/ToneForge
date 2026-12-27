import React, { useState } from "react";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Button,
  Card,
  Text,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import { meaning } from "../theme/tokens";
import type { CoverageReport } from "../../core/domain/DocumentSnapshot";
import { useShellAnnouncer } from "../shell/announcementContext";
import { isTrackedEditingEnabled, prepareReformatHost } from "../../reformat";
import { formatDiagnostics, probeOfficeRuntime } from "../../shared/office/diagnostics";
import { loadState } from "../../core/state/persistence";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { isDecisionRoleConfigured, isGeneralRoleConfigured } from "../settings/providerComposition";
import type { SemanticFailureCode } from "../../analysis/semantic/failures";
import { humanise } from "../findingLabels";
import { diagnoseSituation, type TroubleshootingInput } from "../troubleshooting/checks";

/** Re-exported so a caller need not know the registry moved out of this component. */
export type { TroubleshootingNote } from "../troubleshooting/checks";

const useStyles = makeStyles({
  /*
   * The raw diagnostic output. `Card` supplies the Fluent surface (border,
   * radius, background); this only makes the block scrollable and monospaced,
   * so a long capability dump cannot stretch the pane.
   */
  output: {
    display: "block",
    overflow: "auto",
    maxHeight: "18rem",
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    whiteSpace: "pre-wrap",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginTop: "0.5rem",
  },
  noteList: {
    display: "grid",
    gap: "12px",
    margin: 0,
    padding: 0,
    listStyleType: "none",
  },
  note: {
    padding: "10px 12px",
    borderLeft: `3px solid ${meaning.differsBar}`,
  },
  noteTarget: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
});

interface DebuggingPanelProps {
  coverage?: CoverageReport | null;
  /** Why the current Accept control is unavailable, when it is. */
  acceptBlocker?: string | null;
  /**
   * How much of the document the last Consistency Review actually compared.
   *
   * Passed in rather than derived here because the report belongs to the
   * pane and is shared with the Deterministic Review findings list. Reading
   * it a second time in this panel would produce a second copy of a report the
   * user can already see on the other tab, and could disagree with it.
   */
  consistency?: {
    usedModel: boolean;
    complete: boolean;
    limitations: readonly string[];
    unresolved: number;
    decisionParseFailed: boolean;
  } | null;
  /**
   * Whether Semantic Review is holding a selection, `null` if it has not been
   * opened. Held by the pane for the same reason.
   */
  semanticSelectionCaptured?: boolean | null;
  /**
   * Characters in the captured selection, `null` when none is held.
   *
   * The cap is a size, so the panel can only explain the refusal with the size.
   * See `TroubleshootingInput.semanticSelectionChars`.
   */
  semanticSelectionChars?: number | null;
  /**
   * Whether the last revision on screen was refused by the local preservation
   * check, so a greyed-out Apply can be explained after the user has navigated
   * away from the page that said why.
   */
  semanticPreservationRefused?: boolean;
  /**
   * The failure code the last semantic review ended on, so the panel can explain
   * a review that failed after the user has navigated away from the page that
   * said why. `undefined` means the page has not reported one.
   */
  semanticFailureCode?: SemanticFailureCode | null;
}

/**
 * Read the current state once, in the shape the registry takes.
 *
 * Collected here rather than in the registry so `checks.ts` stays pure and can
 * be called from a surface that already holds this state — Apply and the
 * semantic rewrite both know their own blockers, and neither should have to
 * re-derive them to explain themselves.
 */
function currentInput(input: {
  trackedEditing: boolean;
  coverage: CoverageReport | null;
  acceptBlocker: string | null;
  consistency: {
    usedModel: boolean;
    complete: boolean;
    limitations: readonly string[];
    unresolved: number;
    decisionParseFailed: boolean;
  } | null;
  semanticSelectionCaptured: boolean | null;
  semanticSelectionChars: number | null;
  semanticPreservationRefused: boolean;
  semanticFailureCode: SemanticFailureCode | null;
  contextMenuApi: boolean | null;
  rangedReplacementSupported: boolean | null;
}): TroubleshootingInput {
  const state = loadState();
  return {
    autoScan: state.settings.autoScan,
    trackedEditing: input.trackedEditing,
    coverage: input.coverage,
    semanticProfileActive: selectActiveProfile(state, "semantic") !== null,
    providerConfigured: isGeneralRoleConfigured(state),
    rawTextConsent: state.settings.semanticOptIn,
    acceptBlocker: input.acceptBlocker,
    consistency: input.consistency,
    decisionRoleConfigured: isDecisionRoleConfigured(state),
    decisionFallbackPolicy: state.settings.decisionFallbackPolicy,
    semanticSelectionCaptured: input.semanticSelectionCaptured,
    semanticSelectionChars: input.semanticSelectionChars,
    semanticPreservationRefused: input.semanticPreservationRefused,
    semanticFailureCode: input.semanticFailureCode,
    contextMenuApi: input.contextMenuApi,
    rangedReplacementSupported: input.rangedReplacementSupported,
  };
}

/**
 * Technical troubleshooting surface, intentionally separate from the normal workflow.
 *
 * This panel inspects; it does not configure. The tracked-editing control used to
 * live here, which put an ordinary user decision behind a diagnostics page and —
 * because its enable path never persisted the flag before probing — made the
 * toggle impossible to arm. It is now a Settings section; this panel reports the
 * current armed state so the two surfaces cannot disagree.
 *
 * The engineering detail is grouped into one Fluent `Accordion` (spec §7.10,
 * §32) so the page opens short and a reader expands only the section they came
 * for. Every section is open by default: this is a diagnostics page, and a
 * collapsed panel that hides the answer the user navigated here for is worse
 * than a long page.
 */
export default function DebuggingPanel({
  coverage = null,
  acceptBlocker = null,
  consistency = null,
  semanticSelectionCaptured = null,
  semanticSelectionChars = null,
  semanticPreservationRefused = false,
  semanticFailureCode = null,
}: DebuggingPanelProps): React.ReactNode {
  const styles = useStyles();
  const [capabilities, setCapabilities] = useState<Awaited<
    ReturnType<typeof prepareReformatHost>
  > | null>(null);
  const [diagnostics, setDiagnostics] = useState<string | null>(null);
  const [trackedEditing, setTrackedEditing] = useState(isTrackedEditingEnabled);
  const [busy, setBusy] = useState(false);
  const announce = useShellAnnouncer();

  async function probeCapabilities(): Promise<void> {
    setBusy(true);
    setDiagnostics(null);
    try {
      setCapabilities(await prepareReformatHost());
      announce("Word was checked. The result is below.");
    } catch {
      setCapabilities(null);
      setDiagnostics("Word could not be checked. Open ToneForge inside Word and try again.");
      announce("Word could not be checked. The reason is below.");
    } finally {
      // Re-read rather than assuming: the flag may have changed on the Settings
      // page, and a diagnostics panel that reports a stale value is worse than
      // one that reports none.
      setTrackedEditing(isTrackedEditingEnabled());
      setBusy(false);
    }
  }

  /*
   * Copy whatever the panel is currently showing, so a user can paste it into a
   * support request. The confirmation goes through the pane's single live
   * region (ADR-0062) rather than a local region or toaster.
   */
  async function copyDiagnostics(): Promise<void> {
    const text = [capabilities ? JSON.stringify(capabilities, null, 2) : null, diagnostics]
      .filter((part): part is string => part !== null)
      .join("\n\n");
    if (text.length === 0) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      announce("Results copied.");
    } catch {
      // Do not clobber the output the user is trying to copy: announce the
      // refusal and leave the text on screen to be selected by hand.
      announce("Word did not allow copying. Select the text and copy it yourself.");
    }
  }

  // From this panel's own probe rather than passed in: the probe has not run at
  // this point in most sessions, and `null` is the honest answer — "not yet
  // established" rather than "the host does not have it".
  const contextMenuApi = capabilities === null ? null : capabilities.supportsContextMenuApi;
  // `null` until the probe has run, for the same reason as the context menu: a
  // panel that has not looked cannot say the host lacks something.
  const rangedReplacementSupported =
    capabilities === null ? null : capabilities.supportsRangedReplacement;

  const notes = diagnoseSituation(
    currentInput({
      trackedEditing,
      coverage,
      acceptBlocker,
      consistency,
      semanticSelectionCaptured,
      semanticSelectionChars,
      semanticPreservationRefused,
      semanticFailureCode,
      contextMenuApi,
      rangedReplacementSupported,
    }),
  );

  const hasOutput = capabilities !== null || diagnostics !== null;

  return (
    <div data-page="debugging">
      <Accordion multiple defaultOpenItems={["host", "why", "coverage", "mutation"]}>
        <AccordionItem value="host">
          <AccordionHeader>This version of Word</AccordionHeader>
          <AccordionPanel>
            <div className={styles.actions}>
              <Button onClick={() => void probeCapabilities()} disabled={busy}>
                {busy ? "Checking…" : "Check what Word supports"}
              </Button>
              <Button
                onClick={() => {
                  setDiagnostics(formatDiagnostics(probeOfficeRuntime()));
                  announce("Office was checked. The result is below.");
                }}
              >
                Check Office
              </Button>
              <Button onClick={() => void copyDiagnostics()} disabled={!hasOutput}>
                Copy results
              </Button>
            </div>
            {/* Announcements route through the pane's single shell region (ADR-0062). */}
            {capabilities && (
              <Card>
                <ul className={styles.noteList} aria-label="What this version of Word supports">
                  {Object.entries(capabilities)
                    .filter(([, value]) => typeof value === "boolean")
                    .map(([key, value]) => (
                      <li key={key}>
                        {humanise(key.replace(/^supports/, ""))}: {value ? "yes" : "no"}
                      </li>
                    ))}
                </ul>
              </Card>
            )}
            {diagnostics && (
              <Card>
                <Text as="pre" className={styles.output}>
                  {diagnostics}
                </Text>
              </Card>
            )}
          </AccordionPanel>
        </AccordionItem>

        {/*
          What is actually wrong right now. Above this point the panel answers
          "what does this host support"; this answers "why is the pane not doing
          what I expect", which is the question a person arrives here with.

          The section is titled for the question, not for a control: this is the one
          place every surface's blockers are collected, so the user has somewhere
          to look that is not the surface refusing them. The title was "What to
          check", which named an action rather than the answer to the question.
        */}
        <AccordionItem value="why">
          <AccordionHeader>Why something may not be working</AccordionHeader>
          <AccordionPanel>
            {notes.length === 0 ? (
              /*
               * Enumerated rather than "nothing is wrong", because this registry
               * only sees what it is given and a run of unchecked situations reads
               * as a clean bill of health. Every situation below has a check above;
               * adding one here is the cost of a new input field.
               */
              <p className="tf-sub">
                Nothing is currently standing in the way.
                {/*
                  Only the checks that have actually run. "No review has been run"
                  is not the same as "every review that ran was complete" — a
                  registry that only sees what it is handed cannot tell the user the
                  second thing from the first.
                */}
                {consistency === null
                  ? " Substance has not run."
                  : " Substance compared everything."}
                {contextMenuApi === null
                  ? " The right-click menu has not been checked."
                  : " The right-click menu is supported."}
              </p>
            ) : (
              <ul className={styles.noteList}>
                {notes.map((note) => (
                  <li key={note.id} className={styles.note}>
                    <p>
                      <strong>{note.situation}</strong>
                    </p>
                    <p>{note.cause}</p>
                    <p>{note.remedy}</p>
                    {/*
                      The target, on its own labelled line. Folding it into the
                      remedy prose meant the one actionable part was indistinguishable
                      from the explanation around it.
                    */}
                    <p className={styles.noteTarget}>
                      <span>Change this: </span>
                      {note.remedyTarget.label}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </AccordionPanel>
        </AccordionItem>

        <AccordionItem value="coverage">
          <AccordionHeader>What was read</AccordionHeader>
          <AccordionPanel>
            {coverage ? (
              <Card>
                <Text as="pre" className={styles.output}>
                  {JSON.stringify(
                    {
                      complete: coverage.complete,
                      processedCharacterCount: coverage.processedCharacterCount,
                      examinedNodeCount: coverage.examinedNodeIds.length,
                      unsupported: coverage.unsupported,
                      unprocessed: coverage.unprocessed,
                      excluded: coverage.excluded,
                      acquisition: coverage.acquisition ?? null,
                    },
                    null,
                    2,
                  )}
                </Text>
              </Card>
            ) : (
              <p className="tf-sub">Nothing has been read yet.</p>
            )}
          </AccordionPanel>
        </AccordionItem>

        <AccordionItem value="mutation">
          <AccordionHeader>Changing the document</AccordionHeader>
          <AccordionPanel>
            <p>
              Changes are <strong>{trackedEditing ? "on" : "off"}</strong>. Change this in Settings,
              General.
            </p>
            <p>
              Every change is checked again before it is made, and always appears as a tracked
              change.
            </p>
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
