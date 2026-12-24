/** Links from one card to another engine's finding on the same sentence. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { ItemRef } from "../reviewItem";

export interface RelatedChipsProps {
  refs: readonly ItemRef[];
  onOpen: (itemId: string) => void;
}

const useStyles = makeStyles({
  root: { display: "flex", flexWrap: "wrap", gap: tokens.spacingHorizontalXS },
});

export default function RelatedChips({ refs, onOpen }: RelatedChipsProps): React.ReactNode {
  const styles = useStyles();
  if (refs.length === 0) return null;
  return (
    <div className={styles.root} role="group" aria-label="Related findings">
      {refs.map((ref) => (
        <Button
          key={ref.itemId}
          size="small"
          appearance="outline"
          title={ref.headline}
          onClick={() => onOpen(ref.itemId)}
        >
          {`${ref.label ?? "Related finding"} ▸`}
        </Button>
      ))}
    </div>
  );
}
