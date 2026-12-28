/** Forms, counts and the places to change for one Style finding (§5.4). */
import React from "react";
import { Button, ProgressBar, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { meaning } from "../../theme/tokens";
import { placementOf, type ResolutionOption } from "../resolutions";
import PassageBlock from "./PassageBlock";
import { goToFor, type SheetBodyProps } from "./SheetBodies.shared";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  bar: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 8em) minmax(0, 1fr) auto",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    fontSize: tokens.fontSizeBase200,
  },
  label: { overflowWrap: "anywhere" },
  chosen: {
    backgroundColor: meaning.actTint,
    borderTopColor: meaning.act,
    borderRightColor: meaning.act,
    borderBottomColor: meaning.act,
    borderLeftColor: meaning.act,
  },
});

const SHOWN = 5;

export interface StyleSheetBodyProps extends SheetBodyProps {
  selected: ResolutionOption | undefined;
  onChoose: (resolutionId: string) => void;
}

export default function StyleSheetBody({
  item,
  selected,
  onChoose,
  onSelect,
}: StyleSheetBodyProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const [all, setAll] = React.useState(false);
  const choices = item.resolutions.filter((entry) => entry.choice === true);
  const update = item.resolutions.find(
    (entry) => entry.kind === "updateStandard" && placementOf(entry) === "about",
  );
  const acting =
    selected ??
    item.resolutions.find((entry) => entry.kind === "apply" && placementOf(entry) === "decision");
  const changes = acting?.changes ?? [];
  const most = Math.max(1, ...(item.tally ?? []).map((entry) => entry.count));
  const listed =
    changes.length > 0
      ? changes.map((change) => ({
          index: change.passage,
          becomes: `${change.before} becomes ${change.after || "nothing"}`,
        }))
      : item.passages.map((_passage, index) => ({ index, becomes: undefined }));
  const shown = all ? listed : listed.slice(0, SHOWN);
  const count = acting?.changeCount ?? listed.length;
  const manual =
    (acting ?? item.resolutions.find((entry) => placementOf(entry) === "decision"))?.manual ?? [];

  return (
    <div className={shared.stack}>
      <p className={shared.text}>{item.summary}</p>
      {item.tally === undefined || item.tally.length === 0 ? null : (
        <ul className={shared.list} aria-label="Forms used">
          {item.tally.map((entry) => (
            <li key={entry.label} className={styles.bar}>
              <span className={styles.label}>{entry.label}</span>
              <ProgressBar aria-hidden="true" thickness="large" value={entry.count} max={most} />
              <span>{entry.count}</span>
            </li>
          ))}
        </ul>
      )}
      {choices.length === 0 ? null : (
        <div className={shared.tight} role="group" aria-label="Which form?">
          <h3 className={shared.heading}>Which form?</h3>
          <div className={shared.row}>
            {choices.map((choice) => (
              <Button
                key={choice.id}
                className={mergeClasses(
                  shared.natural,
                  selected?.id === choice.id && styles.chosen,
                )}
                aria-pressed={selected?.id === choice.id}
                disabled={!choice.enabled}
                {...(choice.enabled ? {} : { "aria-describedby": `reason-${choice.id}` })}
                onClick={() => onChoose(choice.id)}
              >
                {choice.formLabel ?? choice.label}
              </Button>
            ))}
          </div>
          {choices.map((choice) =>
            choice.enabled ? null : (
              <p key={choice.id} id={`reason-${choice.id}`} className={shared.note}>
                {`${choice.formLabel ?? choice.label}: ${choice.disabledReason ?? ""}`}
              </p>
            ),
          )}
        </div>
      )}
      {update === undefined ? null : (
        <div className={shared.tight}>
          <div className={shared.row}>
            <Button
              appearance="subtle"
              className={shared.quiet}
              disabled={!update.enabled}
              {...(update.enabled ? {} : { "aria-describedby": "reason-update-profile" })}
              onClick={() => onSelect(update)}
            >
              {update.label}
            </Button>
          </div>
          {update.enabled ? null : (
            <p id="reason-update-profile" className={shared.note}>
              {update.disabledReason}
            </p>
          )}
        </div>
      )}
      <div className={shared.stack}>
        {changes.length > 0 ? <h3 className={shared.heading}>{`To change (${count})`}</h3> : null}
        {shown.map(({ index, becomes }) => {
          const passage = item.passages[index];
          return passage === undefined ? null : (
            <PassageBlock
              key={index}
              passage={passage}
              goTo={goToFor(item, index)}
              onGoTo={onSelect}
              becomes={becomes}
            />
          );
        })}
        {listed.length > shown.length ? (
          <div className={shared.row}>
            <Button appearance="transparent" onClick={() => setAll(true)}>
              {`Show ${listed.length - shown.length} more`}
            </Button>
          </div>
        ) : null}
      </div>
      {manual.length === 0 ? null : (
        <div className={shared.tight}>
          <h3 className={shared.heading}>
            {`${manual.length} more ${manual.length === 1 ? "needs" : "need"} editing by hand`}
          </h3>
          <ul className={shared.list}>
            {manual.map((edit, index) => (
              <li key={`${edit.passage ?? index}-${index}`} className={shared.note}>
                {`"${edit.before}" in ${
                  (edit.passage === undefined ? undefined : item.passages[edit.passage]?.label) ??
                  edit.location
                }: ${edit.reason}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
