/**
 * The one way to quote the document: section name, words in context with the
 * differing words marked, and *Go to*. Stacked at every width.
 */
import React, { useState } from "react";
import { Button, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { IconButton } from "../../components/common/IconButton";
import { toneForgeIcons } from "../../theme/icons";
import { meaning } from "../../theme/tokens";
import type { ReviewPassage } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import { useSheetStyles } from "./sheetStyles";
import { readable } from "../words";

const useStyles = makeStyles({
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
  },
  quote: {
    margin: 0,
    paddingLeft: tokens.spacingHorizontalS,
    borderLeft: `3px solid ${tokens.colorNeutralStroke2}`,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    overflowWrap: "anywhere",
  },
  clamp: {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: "3",
    overflow: "hidden",
  },
  mark: {
    backgroundColor: meaning.differs,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: "underline",
  },
});

/** Roughly three lines of a 320 px pane. */
const SHORT = 130;
const LEAD = 45;

/** Start near the first mark, so the clamp cannot hide the words that differ. */
export function windowPassage(passage: ReviewPassage): ReviewPassage {
  const first = passage.marks?.[0];
  if (passage.excerpt.length <= SHORT || first === undefined || first[0] <= LEAD) return passage;
  const space = passage.excerpt.indexOf(" ", first[0] - LEAD);
  const cut = space >= 0 && space < first[0] ? space + 1 : first[0] - LEAD;
  const shift = cut - 1;
  return {
    ...passage,
    excerpt: `…${passage.excerpt.slice(cut)}`,
    marks: passage.marks?.map(([start, end]): [number, number] => [start - shift, end - shift]),
  };
}

function marked(passage: ReviewPassage, className: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let at = 0;
  (passage.marks ?? []).forEach(([start, end]) => {
    if (start < at || end > passage.excerpt.length) return;
    parts.push(readable(passage.excerpt.slice(at, start)));
    parts.push(
      <mark key={start} className={className}>
        {readable(passage.excerpt.slice(start, end))}
      </mark>,
    );
    at = end;
  });
  parts.push(readable(passage.excerpt.slice(at)));
  return parts;
}

/** Two passages can share a section, so the button also says which words it goes to. */
function goToName({ label, excerpt, marks }: ReviewPassage): string {
  const mark = marks?.[0];
  const words = mark === undefined ? "" : readable(excerpt.slice(mark[0], mark[1])).trim();
  return words === "" || words.length > 40 ? `Go to ${label}` : `Go to ${words} in ${label}`;
}

export interface PassageBlockProps {
  passage: ReviewPassage;
  /** Shown before the section name, e.g. "A" or "Compared with". */
  lead?: string | undefined;
  goTo?: ResolutionOption | undefined;
  onGoTo?: ((option: ResolutionOption) => void) | undefined;
  /** What the quoted words become, under the quote. */
  becomes?: string | undefined;
}

export default function PassageBlock({
  passage,
  lead,
  goTo,
  onGoTo,
  becomes,
}: PassageBlockProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const reasonId = React.useId();
  const [full, setFull] = useState(false);
  const shown = full ? passage : windowPassage(passage);
  const heading = lead === undefined ? passage.label : `${lead} · ${passage.label}`;
  const reason = passage.unavailable ?? (goTo?.enabled === false ? goTo.disabledReason : undefined);
  const GoIcon = toneForgeIcons.goToText;
  return (
    <div className={shared.tight} role="group" aria-label={heading}>
      <div className={styles.head}>
        <h3 className={shared.heading}>{heading}</h3>
        {goTo !== undefined && onGoTo !== undefined ? (
          <IconButton
            name={goToName(passage)}
            className={shared.natural}
            icon={<GoIcon aria-hidden="true" />}
            disabled={!goTo.enabled || passage.unavailable !== undefined}
            {...(reason === undefined ? {} : { "aria-describedby": reasonId })}
            onClick={() => onGoTo(goTo)}
          />
        ) : null}
      </div>
      {reason !== undefined ? (
        <p id={reasonId} className={shared.note}>
          {reason}
        </p>
      ) : null}
      <blockquote className={mergeClasses(styles.quote, full ? undefined : styles.clamp)}>
        {marked(shown, styles.mark)}
      </blockquote>
      {becomes !== undefined ? <p className={shared.note}>{becomes}</p> : null}
      {passage.excerpt.length > SHORT ? (
        <div className={shared.row}>
          <Button appearance="transparent" className={shared.quiet} onClick={() => setFull(!full)}>
            {full ? "Show less" : "Show full passage"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
