/** What was learned, each line kept or left out, before anything is saved. */
import React from "react";
import { Button, Checkbox, makeStyles, tokens } from "@fluentui/react-components";
import { useSheetStyles } from "../workspace/components/sheetStyles";

const useStyles = makeStyles({
  value: { fontWeight: tokens.fontWeightSemibold },
  line: { borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, paddingBottom: "2px" },
});

export interface LearnedChoice {
  readonly id: string;
  readonly title: string;
  readonly value: string;
  /** How strong the evidence is: "14 of 15 places". */
  readonly evidence?: string;
}

export interface LearnedChoicesProps {
  choices: readonly LearnedChoice[];
  /** The one filled button, given how many are kept. */
  action: (kept: number) => string;
  onKeep: (ids: ReadonlySet<string>) => void;
  onDiscard: () => void;
  children?: React.ReactNode;
}

export function LearnedChoices({
  choices,
  action,
  onKeep,
  onDiscard,
  children,
}: LearnedChoicesProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const [left, setLeft] = React.useState<ReadonlySet<string>>(new Set());
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => heading.current?.focus(), []);
  const kept = choices.filter(({ id }) => !left.has(id)).map(({ id }) => id);

  function toggle(id: string, keep: boolean): void {
    const next = new Set(left);
    if (keep) next.delete(id);
    else next.add(id);
    setLeft(next);
  }

  return (
    <div className={shared.stack}>
      <h3 ref={heading} tabIndex={-1} className={shared.title}>
        {choices.length === 0 ? "Nothing learned" : `Learned ${choices.length}`}
      </h3>
      {choices.length === 0 ? (
        <p className={shared.text}>
          Nothing was used often enough to be sure. Try a longer sample.
        </p>
      ) : (
        <ul className={shared.list} aria-label="What was learned">
          {choices.map(({ id, title, value, evidence }) => (
            <li key={id} className={styles.line}>
              <Checkbox
                checked={!left.has(id)}
                onChange={(_event, data) => toggle(id, data.checked === true)}
                label={
                  <>
                    {title}: <span className={styles.value}>{value}</span>
                    {evidence === undefined ? null : (
                      <span className={shared.note}>{`, ${evidence}`}</span>
                    )}
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {children}
      <div className={shared.row}>
        {choices.length === 0 ? null : (
          <Button
            appearance="primary"
            disabled={kept.length === 0}
            onClick={() => onKeep(new Set(kept))}
          >
            {kept.length === 0 ? "Keep at least one" : action(kept.length)}
          </Button>
        )}
        <Button onClick={onDiscard}>Try another sample</Button>
      </div>
    </div>
  );
}
