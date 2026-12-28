/** What the chosen rules ask a report to contain, and where this one does (SB-18). */
import React from "react";
import { Button, Checkbox, mergeClasses } from "@fluentui/react-components";
import { useSheetStyles } from "./sheetStyles";
import { readable } from "../words";

export interface RequirementRow {
  id: string;
  label: string;
  rules: readonly string[];
  state: "found" | "differs" | "notFound" | "mayNotApply";
  onlyIf: string | undefined;
  /** The passage that answers it. */
  text: string | undefined;
  /** Wording the rule sets out that the report does not have. */
  missing: readonly string[];
  /** Set when the author has corrected this row. */
  own: boolean;
}

export interface RequirementListProps {
  sets: readonly { id: string; name: string; version: string; chosen: boolean }[];
  onChoose: (id: string, chosen: boolean) => void;
  rows: readonly RequirementRow[];
  goTo: (id: string) => void;
  onCorrect: (id: string, isThere: boolean) => void;
}

const LONGEST = 200;
const shortened = (text: string): string =>
  text.length <= LONGEST ? text : `${text.slice(0, LONGEST).trimEnd()}…`;

const STATES = {
  found: "Found",
  differs: "The wording is not the same as the rule's",
  notFound: "Not found",
  mayNotApply: "Not found",
} as const;

function Row({
  row,
  goTo,
  onCorrect,
}: { row: RequirementRow } & Pick<RequirementListProps, "goTo" | "onCorrect">): React.ReactNode {
  const styles = useSheetStyles();
  const { id, label, rules, state, onlyIf, text, missing, own } = row;
  const there = state === "found";
  return (
    <li className={styles.tight}>
      <p className={styles.text}>{label}</p>
      <p className={styles.heading}>{`${STATES[state]}${own ? ", marked by you" : ""}`}</p>
      {there || onlyIf === undefined ? null : (
        <p className={styles.note}>{`Needed only if ${onlyIf}.`}</p>
      )}
      {text === undefined ? null : (
        <p className={styles.note}>{`“${readable(shortened(text))}”`}</p>
      )}
      {missing.length === 0 ? null : (
        <>
          <p className={styles.note}>The rule also says:</p>
          {missing.map((sentence) => (
            <p key={sentence} className={styles.note}>{`“${sentence}”`}</p>
          ))}
        </>
      )}
      {rules.map((rule) => (
        <p key={rule} className={styles.note}>
          {rule}
        </p>
      ))}
      <div className={styles.row}>
        {text === undefined ? null : (
          <Button size="small" aria-label={`Go to: ${label}`} onClick={() => goTo(id)}>
            Go to
          </Button>
        )}
        <Button
          size="small"
          appearance="subtle"
          aria-label={`${there ? "This is not it" : "It is there"}: ${label}`}
          onClick={() => onCorrect(id, !there)}
        >
          {there ? "This is not it" : "It is there"}
        </Button>
      </div>
    </li>
  );
}

export default function RequirementList({
  sets,
  onChoose,
  rows,
  goTo,
  onCorrect,
}: RequirementListProps): React.ReactNode {
  const styles = useSheetStyles();
  const group = (title: string, states: readonly RequirementRow["state"][]): React.ReactNode => {
    const own = rows.filter(({ state }) => states.includes(state));
    if (own.length === 0) return null;
    return (
      <section className={styles.stack} aria-label={title}>
        <h3 className={styles.title}>{`${title} (${own.length})`}</h3>
        <ul className={mergeClasses(styles.list, styles.apart)}>
          {own.map((row) => (
            <Row key={row.id} row={row} goTo={goTo} onCorrect={onCorrect} />
          ))}
        </ul>
      </section>
    );
  };
  return (
    <div className={mergeClasses(styles.stack, styles.apart)}>
      <div role="group" aria-label="Rules that apply" className={styles.tight}>
        <p className={styles.heading}>Rules that apply</p>
        {sets.map(({ id, name, version, chosen }) => (
          <div key={id}>
            <Checkbox
              label={name}
              checked={chosen}
              onChange={(_event, data) => onChoose(id, data.checked === true)}
            />
            {chosen ? <p className={styles.note}>{version}</p> : null}
          </div>
        ))}
      </div>
      {rows.length === 0 ? null : (
        <p className={styles.note}>
          Only usual wording is recognised. Look yourself for anything not found, and read what is
          found: this does not show that the report meets the rules.
        </p>
      )}
      {group("To check", ["notFound", "differs"])}
      {group("Needed only in some reports", ["mayNotApply"])}
      {group("Found", ["found"])}
    </div>
  );
}
