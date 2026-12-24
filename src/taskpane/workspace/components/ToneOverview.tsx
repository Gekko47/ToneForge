/** What is expected, how the document reads, and each section at a glance. */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { DisclosurePanel } from "../../components/common";

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalXS },
  text: { margin: 0, overflowWrap: "anywhere" },
  sections: {
    margin: 0,
    padding: 0,
    listStyleType: "none",
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
  },
});

/** The overview half of the tone view model; components stay engine-free. */
export interface ToneOverviewProps {
  view: {
    overview: {
      expected: string;
      observed: string;
      counts: Readonly<Record<"high" | "medium" | "low" | "informational", number>>;
    };
    sections: readonly {
      id: string;
      heading: string;
      purpose: string;
      tone: string;
      status: string;
    }[];
  };
}

export default function ToneOverview({ view }: ToneOverviewProps): React.ReactNode {
  const styles = useStyles();
  const { counts } = view.overview;
  return (
    <section className={styles.root} aria-label="Tone overview">
      <p className={styles.text}>{view.overview.expected}</p>
      <p className={styles.text}>{view.overview.observed}</p>
      <p className={styles.text}>
        {`High ${counts.high} · Medium ${counts.medium} · Low ${counts.low} · For information ${counts.informational}`}
      </p>
      <DisclosurePanel title="Section by section">
        <ul className={styles.sections}>
          {view.sections.map((section) => (
            <li key={section.id} className={styles.text}>
              <strong>{section.heading}</strong>
              {` (${section.purpose}): ${section.status}`}
              {section.tone.length > 0 ? `, reads ${section.tone}` : ""}
            </li>
          ))}
        </ul>
      </DisclosurePanel>
    </section>
  );
}
