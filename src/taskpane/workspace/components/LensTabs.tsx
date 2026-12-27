/** All, Style, Tone and Substance, each with its open count. */
import React from "react";
import { Tab, TabList, makeStyles } from "@fluentui/react-components";

export type Lens = "all" | "style" | "tone" | "substance";

export const LENSES: readonly { lens: Lens; label: string }[] = [
  { lens: "all", label: "All" },
  { lens: "style", label: "Style" },
  { lens: "tone", label: "Tone" },
  { lens: "substance", label: "Substance" },
];

const useStyles = makeStyles({
  // At 300 px with large counts the strip scrolls rather than wrapping.
  root: { maxWidth: "100%", overflowX: "auto" },
});

export interface LensTabsProps {
  lens: Lens;
  counts: Readonly<Record<Lens, number>>;
  onSelect: (lens: Lens) => void;
}

export default function LensTabs({ lens, counts, onSelect }: LensTabsProps): React.ReactNode {
  const styles = useStyles();
  return (
    <TabList
      size="small"
      className={styles.root}
      selectedValue={lens}
      onTabSelect={(_event, data) => {
        const next = LENSES.find((entry) => entry.lens === data.value);
        if (next !== undefined) onSelect(next.lens);
      }}
      aria-label="Findings to show"
    >
      {LENSES.map((entry) => (
        <Tab key={entry.lens} value={entry.lens}>
          {counts[entry.lens] > 0 ? `${entry.label} ${counts[entry.lens]}` : entry.label}
        </Tab>
      ))}
    </TabList>
  );
}
