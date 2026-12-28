/**
 * A profile as rows: each names a setting and shows its value, and opens in
 * place of the page (ADR-0195).
 *
 * The editors keep their shape: a group holds settings, and a setting holds its
 * controls. Closed, a setting is one row. Open, it is the only thing drawn, so
 * Back returns to the same place.
 */
import React from "react";
import { Button, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { toneForgeIcons } from "../theme/icons";
import { meaning } from "../theme/tokens";
import { SheetFrame } from "../workspace/components/ReviewSheet";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { profileRow } from "./rows";

export interface ProfileRowsState {
  /** The open setting, or null when the rows are shown. */
  readonly open: string | null;
  readonly onOpen: (id: string) => void;
  readonly onBack: () => void;
  readonly valueOf: (id: string) => string;
  /** Settings changed since the version in use. */
  readonly changed: ReadonlySet<string>;
  /** Fields that live beside the profile's own, such as the checks of a document with itself. */
  readonly extra?: (id: string) => React.ReactNode;
}

export const ProfileRowsContext = React.createContext<ProfileRowsState | null>(null);

function useProfileRows(): ProfileRowsState {
  const state = React.useContext(ProfileRowsContext);
  if (state === null) throw new Error("Profile rows must be inside ProfileRowsContext");
  return state;
}

const useStyles = makeStyles({
  group: { marginTop: tokens.spacingVerticalL },
  row: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    width: "100%",
    minHeight: "40px",
    height: "auto",
    paddingLeft: tokens.spacingHorizontalS,
    paddingRight: 0,
    textAlign: "left",
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightRegular,
    borderRadius: 0,
    borderLeft: "3px solid transparent",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    /* High contrast draws transparent borders, which would mark every row as changed. */
    "@media (forced-colors: active)": { borderLeftColor: "Canvas" },
  },
  changed: {
    borderLeftColor: meaning.act,
    "@media (forced-colors: active)": { borderLeftColor: "Highlight" },
  },
  words: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: tokens.spacingHorizontalM,
    flex: "1 1 0",
    minWidth: 0,
  },
  value: {
    fontWeight: tokens.fontWeightSemibold,
    overflowWrap: "anywhere",
    minWidth: 0,
  },
  unset: {
    fontWeight: tokens.fontWeightRegular,
    color: tokens.colorNeutralForeground2,
  },
  fields: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalM },
});

/** Settings under one heading. */
export function ProfileGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactNode {
  const { open } = useProfileRows();
  const shared = useSheetStyles();
  const styles = useStyles();
  if (open !== null) return children;
  return (
    <section className={styles.group} aria-label={title}>
      <h2 className={shared.title}>{title}</h2>
      {children}
    </section>
  );
}

export interface ProfileSettingProps {
  /** Its id in `rows.ts`, which holds its title and its value. */
  id: string;
  /** For a row that is not a setting of the profile itself, such as protection. */
  title?: string;
  /** Parts of this setting that this version of Word cannot read. */
  unchecked?: readonly { label: string; reason: string }[];
  children: React.ReactNode;
}

/** One setting: a row when closed, its controls when open. */
export function ProfileSetting({
  id,
  title: ownTitle,
  unchecked = [],
  children,
}: ProfileSettingProps): React.ReactNode {
  const { open, onOpen, onBack, valueOf, changed, extra } = useProfileRows();
  const styles = useStyles();
  const shared = useSheetStyles();
  const title = ownTitle ?? profileRow(id).title;
  if (open === id) {
    return (
      <SheetFrame title={title} backLabel="Profile" onBack={onBack} focusKey={`profile:${id}`}>
        {unchecked.length > 0 ? (
          <ul className={shared.list} aria-label="Not read in this Word version">
            {unchecked.map((entry) => (
              <li key={entry.label} className={shared.note}>
                <strong>{entry.label}:</strong> {entry.reason}
              </li>
            ))}
          </ul>
        ) : null}
        <div className={styles.fields}>
          {children}
          {extra?.(id)}
        </div>
      </SheetFrame>
    );
  }
  if (open !== null) return null;
  const value = valueOf(id);
  const isChanged = changed.has(id);
  // Said on the closed row: a standard that is set and never read looks like one that passed.
  const unread =
    unchecked.length === 0 ? null : `${unchecked.length} not read in this Word version`;
  const Chevron = toneForgeIcons.expand;
  return (
    <Button
      appearance="subtle"
      className={mergeClasses(styles.row, isChanged && styles.changed)}
      data-profile-row={id}
      aria-label={`${title}: ${value}${isChanged ? ", changed" : ""}${unread === null ? "" : `, ${unread}`}`}
      onClick={() => onOpen(id)}
    >
      <span className={styles.words}>
        <span>{title}</span>
        <span className={mergeClasses(styles.value, value === "Not set" && styles.unset)}>
          {value}
        </span>
        {unread === null ? null : <span className={shared.note}>{unread}</span>}
      </span>
      <Chevron aria-hidden="true" />
    </Button>
  );
}
