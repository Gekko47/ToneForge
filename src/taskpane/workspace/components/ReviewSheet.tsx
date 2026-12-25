/**
 * One finding, in the page and in place of the list (findings UX §4.2, §5.3).
 *
 * Not a modal: the pane's one live region stays reachable, there is no portal
 * and no focus trap. Opening, and advancing, move focus to the title.
 */
import React, { useEffect, useRef } from "react";
import { Badge, Button, makeStyles, tokens } from "@fluentui/react-components";
import { toneForgeIcons } from "../../theme/icons";
import type { ReviewItem } from "../reviewItem";
import { ENGINE_LABELS } from "../statuses";
import { PRIORITY_WORDS, confidenceWords } from "../words";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  bar: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalXS,
  },
  lens: { flexGrow: 1 },
});

export interface SheetFrameProps {
  /** Names the region and receives focus on opening. */
  title: string;
  backLabel: string;
  onBack: () => void;
  /** Right of the back control: position and previous/next. */
  headerEnd?: React.ReactNode | undefined;
  /** Changes when the sheet shows something else, so focus moves to the title. */
  focusKey: string;
  children: React.ReactNode;
}

/** The back control and title every sheet shares. */
export function SheetFrame({
  title,
  backLabel,
  onBack,
  headerEnd,
  focusKey,
  children,
}: SheetFrameProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const heading = useRef<HTMLHeadingElement | null>(null);
  const BackIcon = toneForgeIcons.back;
  useEffect(() => {
    heading.current?.focus();
  }, [focusKey]);
  return (
    <section className={shared.stack} aria-label={title} data-sheet={focusKey}>
      <div className={styles.bar}>
        <Button appearance="subtle" icon={<BackIcon aria-hidden="true" />} onClick={onBack}>
          {backLabel}
        </Button>
        <span className={styles.lens} />
        {headerEnd}
      </div>
      <h2 ref={heading} tabIndex={-1} className={shared.title}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export interface ReviewSheetProps {
  item: ReviewItem;
  /** Zero-based place among the open items, or -1 when this one is not open. */
  position: number;
  count: number;
  onBack: () => void;
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  children: React.ReactNode;
}

export default function ReviewSheet({
  item,
  position,
  count,
  onBack,
  onPrevious,
  onNext,
  children,
}: ReviewSheetProps): React.ReactNode {
  const shared = useSheetStyles();
  const Previous = toneForgeIcons.previousItem;
  const Next = toneForgeIcons.nextItem;
  const confidence = confidenceWords(item);
  return (
    <SheetFrame
      title={item.headline}
      backLabel={ENGINE_LABELS[item.engine]}
      onBack={onBack}
      focusKey={item.key}
      headerEnd={
        <>
          <Button
            appearance="subtle"
            aria-label="Previous finding"
            icon={<Previous aria-hidden="true" />}
            disabled={onPrevious === undefined}
            onClick={onPrevious}
          />
          <Button
            appearance="subtle"
            aria-label="Next finding"
            icon={<Next aria-hidden="true" />}
            disabled={onNext === undefined}
            onClick={onNext}
          />
          {position >= 0 ? (
            <span className={shared.note}>{`${position + 1} of ${count}`}</span>
          ) : null}
        </>
      }
    >
      <div className={shared.row}>
        <Badge
          appearance="tint"
          shape="rounded"
          color={item.priority === "high" ? "danger" : "informative"}
        >
          {PRIORITY_WORDS[item.priority]}
        </Badge>
        {confidence === null ? null : (
          <Badge appearance="outline" shape="rounded" color="informative">
            {confidence}
          </Badge>
        )}
      </div>
      {children}
    </SheetFrame>
  );
}
