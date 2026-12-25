/**
 * The rewrite review (findings UX §5.9): what differs in plain words, one
 * revision box, a one-line preservation status, the assessment collapsed and a
 * sticky decision footer.
 *
 * Deviations lead and no dimension is named. The assessment is the model's
 * account, not a finding, and is worded as one.
 */
import React, { useId } from "react";
import { Button, Checkbox, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import type {
  MeaningPreservationAssessment,
  SemanticAssessment,
} from "../../../analysis/semantic/contracts";
import type { PreservationReport } from "../../../analysis/semantic/preservationValidator";
import { DisclosurePanel, StickyActionBar } from "../common";
import ChangeMarks from "../../workspace/components/ChangeMarks";
import TrackedOff, { type TrackedOffProps } from "../../workspace/components/TrackedOff";
import { useSheetStyles } from "../../workspace/components/sheetStyles";

type Observation = SemanticAssessment["observations"][number];

/** Deviations shown before anything is expanded; the rest join the assessment. */
const LEADING = 3;

const ALIGNMENT_ORDER: Readonly<Record<Observation["alignment"], number>> = {
  material_deviation: 0,
  minor_deviation: 1,
  aligned: 2,
};

const MEANING_LABEL: Readonly<Record<keyof MeaningPreservationAssessment, string>> = {
  qualificationPreserved: "hedging",
  attributionPreserved: "attribution",
  causationPreserved: "causation",
  responsibilityPreserved: "responsibility",
  certaintyPreserved: "certainty",
};

export interface RevisionAction {
  disabled: boolean;
  /** Why it is disabled, when there is a sentence for it. */
  blocker: string | null;
  onPress: () => void;
}

export interface RevisionSheetProps {
  original: string;
  assessment: SemanticAssessment;
  /** Absent when the model proposed nothing. */
  revision?:
    | {
        /** The model's wording, or the author's edit of it. */
        text: string;
        edited: boolean;
        onEdit: (text: string) => void;
        onRestore: () => void;
        report: PreservationReport;
        meaning: MeaningPreservationAssessment;
        needsTick: boolean;
        acknowledged: boolean;
        onAcknowledge: (acknowledged: boolean) => void;
        applying: boolean;
        regenerating: boolean;
        apply: RevisionAction;
        keep: RevisionAction;
        regenerate: RevisionAction;
        trackedOff?: TrackedOffProps | undefined;
      }
    | undefined;
  refusalReason?: string | undefined;
}

const useStyles = makeStyles({
  root: {
    paddingLeft: tokens.spacingHorizontalL,
    paddingRight: tokens.spacingHorizontalL,
  },
  box: { width: "100%", fontSize: tokens.fontSizeBase300 },
});

function Observations({ items }: { items: readonly Observation[] }): React.ReactNode {
  const shared = useSheetStyles();
  return (
    <ul className={shared.list}>
      {items.map((item, index) => (
        <li key={index} className={shared.text}>
          {item.alignment === "aligned" ? "Matches. " : ""}
          {item.explanation}
          {typeof item.evidenceQuote === "string" ? (
            <>
              {" "}
              <q>{item.evidenceQuote}</q>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function PreservationLine({
  revision,
}: {
  revision: NonNullable<RevisionSheetProps["revision"]>;
}): React.ReactNode {
  const shared = useSheetStyles();
  const { report, meaning } = revision;
  const first = report.warnings.find((w) => w.tier === "hard") ?? report.warnings[0];
  const more = report.warnings.length - 1;
  const lost = (Object.keys(MEANING_LABEL) as (keyof MeaningPreservationAssessment)[])
    .filter((key) => meaning[key] === false)
    .map((key) => MEANING_LABEL[key]);
  return (
    <div className={shared.tight}>
      <p className={shared.text}>
        {first === undefined
          ? "No figures, dates, references or qualifiers change."
          : `${first.message}${more > 0 ? ` ${more} more in the full assessment.` : ""}`}
      </p>
      {lost.length > 0 ? (
        <p className={shared.note}>{`The model says it may not have kept ${lost.join(", ")}.`}</p>
      ) : null}
      {revision.needsTick ? (
        <Checkbox
          label="I have read the differences above and want to apply this revision anyway."
          checked={revision.acknowledged}
          onChange={(_event, data) => revision.onAcknowledge(data.checked === true)}
        />
      ) : null}
    </div>
  );
}

function Footer({
  revision,
}: {
  revision: NonNullable<RevisionSheetProps["revision"]>;
}): React.ReactNode {
  const shared = useSheetStyles();
  const id = useId();
  const { apply, keep, regenerate, trackedOff } = revision;
  // One sentence per distinct reason, above the buttons it explains.
  const reasons = Array.from(
    new Set(
      [apply, keep, regenerate].flatMap((action) =>
        action.disabled && action.blocker !== null ? [action.blocker] : [],
      ),
    ),
  );
  const described = (action: RevisionAction): { "aria-describedby"?: string } => {
    const index = action.blocker === null ? -1 : reasons.indexOf(action.blocker);
    return action.disabled && index >= 0 ? { "aria-describedby": `${id}-${index}` } : {};
  };
  return (
    <StickyActionBar className={shared.bleed}>
      <div className={shared.footer}>
        {reasons.map((reason, index) => (
          <p key={reason} id={`${id}-${index}`} className={shared.note}>
            {reason}
          </p>
        ))}
        {trackedOff !== undefined ? (
          <TrackedOff {...trackedOff} />
        ) : (
          <div className={shared.row}>
            <Button
              appearance="primary"
              disabled={apply.disabled}
              {...described(apply)}
              onClick={apply.onPress}
            >
              {revision.applying ? "Applying…" : "Apply revision"}
            </Button>
          </div>
        )}
        <div className={shared.row}>
          <Button
            appearance="subtle"
            className={shared.quiet}
            disabled={keep.disabled}
            {...described(keep)}
            onClick={keep.onPress}
          >
            Keep original
          </Button>
          <Button
            appearance="subtle"
            className={shared.quiet}
            disabled={regenerate.disabled}
            {...described(regenerate)}
            onClick={regenerate.onPress}
          >
            {revision.regenerating ? "Asking again…" : "Regenerate"}
          </Button>
        </div>
      </div>
    </StickyActionBar>
  );
}

export default function RevisionSheet({
  original,
  assessment,
  revision,
  refusalReason,
}: RevisionSheetProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const titleId = useId();
  const ordered = [...assessment.observations].sort(
    (a, b) => ALIGNMENT_ORDER[a.alignment] - ALIGNMENT_ORDER[b.alignment],
  );
  const leading = ordered.filter((item) => item.alignment !== "aligned").slice(0, LEADING);
  const rest = ordered.filter((item) => !leading.includes(item));
  const warnings = revision?.report.warnings ?? [];

  return (
    <section className={`${styles.root} ${shared.stack}`} aria-labelledby={titleId}>
      <h2 id={titleId} className={shared.title}>
        {revision === undefined ? "Nothing to change" : "Suggested revision"}
      </h2>
      <p className={shared.text}>{assessment.summary}</p>
      {leading.length > 0 ? <Observations items={leading} /> : null}

      {revision === undefined ? (
        <p className={shared.text}>{refusalReason ?? "The model proposed no revision."}</p>
      ) : (
        <>
          <div className={shared.tight}>
            {revision.text.trim() === original.trim() ? (
              <p className={shared.note}>
                This is the same text. Apply would write the same words back.
              </p>
            ) : null}
            <ChangeMarks
              original={original}
              revised={revision.text}
              editor={
                <Textarea
                  aria-label="Revision wording"
                  className={styles.box}
                  resize="vertical"
                  rows={6}
                  value={revision.text}
                  disabled={revision.applying}
                  onChange={(_event, data) => revision.onEdit(data.value)}
                />
              }
            />
            {revision.edited ? (
              <div className={shared.row}>
                <Button appearance="subtle" className={shared.quiet} onClick={revision.onRestore}>
                  Restore suggested text
                </Button>
              </div>
            ) : null}
          </div>
          <PreservationLine revision={revision} />
          {refusalReason !== undefined && !revision.edited ? (
            <p className={shared.note}>{refusalReason}</p>
          ) : null}
        </>
      )}

      {rest.length > 0 || warnings.length > 1 ? (
        <DisclosurePanel title="Full assessment">
          <div className={shared.tight}>
            {warnings.length > 1 ? (
              <ul className={shared.list}>
                {warnings.map((warning, index) => (
                  <li key={index} className={shared.text}>
                    {warning.message}
                  </li>
                ))}
              </ul>
            ) : null}
            <Observations items={rest} />
          </div>
        </DisclosurePanel>
      ) : null}

      {revision !== undefined ? <Footer revision={revision} /> : null}
    </section>
  );
}
