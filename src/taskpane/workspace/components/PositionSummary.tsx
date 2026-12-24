/** The class of a finding, the positions taken and what was checked, in words. */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { DisclosurePanel } from "../../components/common";
import { toneForgeIcons } from "../../theme/icons";
import type { ItemComparison } from "../reviewItem";

const RESULT_WORDS = { passed: "Yes", failed: "No", not_applicable: "Not checked" } as const;

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalXXS },
  banner: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalXXS,
    fontWeight: tokens.fontWeightSemibold,
  },
  text: { margin: 0, overflowWrap: "anywhere" },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalL, overflowWrap: "anywhere" },
});

export default function PositionSummary({
  comparison,
}: {
  comparison: ItemComparison;
}): React.ReactNode {
  const styles = useStyles();
  const Icon = toneForgeIcons.info;
  return (
    <div className={styles.root}>
      <p className={styles.banner}>
        <Icon aria-hidden="true" />
        {comparison.banner}
      </p>
      <p className={styles.text}>{comparison.confidence}</p>
      <ul className={styles.list} aria-label="Positions taken">
        {comparison.positions.map((position, index) => (
          <li key={`${position.value}-${index}`}>
            {`${position.value}: ${position.count}`}
            {position.basis !== undefined ? ` · cites ${position.basis}` : ""}
          </li>
        ))}
      </ul>
      {comparison.alsoStated !== undefined ? (
        <p className={styles.text}>{comparison.alsoStated}</p>
      ) : null}
      <DisclosurePanel title="What was checked">
        <ul className={styles.list}>
          {comparison.checks.map((check) => (
            <li key={check.label}>{`${check.label}: ${RESULT_WORDS[check.result]}`}</li>
          ))}
        </ul>
      </DisclosurePanel>
    </div>
  );
}
