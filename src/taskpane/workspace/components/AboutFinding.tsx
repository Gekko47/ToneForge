/** Everything that explains a finding, collapsed below its passages. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { DisclosurePanel } from "../../components/common";
import type { ItemComparison, ReviewItem } from "../reviewItem";
import { placementOf, type ResolutionOption } from "../resolutions";
import { confidenceWords } from "../words";
import RelatedChips from "./RelatedChips";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  rows: {
    margin: 0,
    display: "grid",
    gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr)",
    columnGap: tokens.spacingHorizontalS,
    rowGap: tokens.spacingVerticalXXS,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  term: { margin: 0, fontWeight: tokens.fontWeightSemibold },
  value: { margin: 0 },
});

const RESULT_WORDS = { passed: "yes", failed: "no", not_applicable: "not checked" } as const;

function Comparison({ comparison }: { comparison: ItemComparison }): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <div className={styles.tight}>
      <p className={styles.text}>{comparison.banner}</p>
      <ul className={styles.list}>
        {comparison.positions.map((position) => (
          <li key={position.value} className={styles.note}>
            {[position.value, position.count, position.basis].filter(Boolean).join(" · ")}
          </li>
        ))}
      </ul>
      {comparison.checks.length > 0 ? (
        <>
          <h3 className={styles.heading}>What was checked</h3>
          <ul className={styles.list}>
            {comparison.checks.map((check) => (
              <li key={check.label} className={styles.note}>
                {`${check.label}: ${RESULT_WORDS[check.result]}`}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export interface AboutFindingProps {
  item: ReviewItem;
  note?: string | undefined;
  onSelect: (resolution: ResolutionOption) => void;
  onOpenRelated: (itemId: string) => void;
}

export default function AboutFinding({
  item,
  note,
  onSelect,
  onOpenRelated,
}: AboutFindingProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  // A profile update is offered in the body, where the forms are.
  const actions = item.resolutions.filter(
    (entry) => placementOf(entry) === "about" && entry.kind !== "updateStandard",
  );
  const sure = item.comparison?.confidence ?? confidenceWords(item);
  return (
    <DisclosurePanel title="About this finding">
      <div className={shared.stack}>
        {item.whyItMatters === undefined ? null : (
          <p className={shared.text}>{item.whyItMatters}</p>
        )}
        {note === undefined ? null : <p className={shared.note}>{note}</p>}
        {item.comparison === undefined ? null : <Comparison comparison={item.comparison} />}
        {sure === null ? null : <p className={shared.note}>{`How sure: ${sure}`}</p>}
        {item.related.length === 0 ? null : (
          <div className={shared.row}>
            <RelatedChips refs={item.related} onOpen={onOpenRelated} />
          </div>
        )}
        {item.details === undefined ? null : (
          <div className={shared.tight}>
            <h3 className={shared.heading}>{item.details.title ?? "Details"}</h3>
            {item.details.text === undefined ? null : (
              <p className={shared.note}>{item.details.text}</p>
            )}
            <dl className={styles.rows}>
              {(item.details.rows ?? []).map((row, index) => (
                <React.Fragment key={`${row.label}-${index}`}>
                  <dt className={styles.term}>{row.label}</dt>
                  <dd className={styles.value}>{row.value}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        )}
        {actions.length === 0 ? null : (
          <div className={shared.row}>
            {actions.map((entry) => (
              <Button key={entry.id} disabled={!entry.enabled} onClick={() => onSelect(entry)}>
                {entry.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </DisclosurePanel>
  );
}
