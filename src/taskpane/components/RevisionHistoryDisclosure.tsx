import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { formatRevision, type StyleProfile } from "../../core/domain/StyleProfile";
import { DisclosurePanel } from "./common";

const useEditorNoteStyles = makeStyles({
  root: {
    marginTop: tokens.spacingVerticalL,
  },
});

export default function RevisionHistoryDisclosure({
  history,
  onRestore,
}: {
  history: readonly StyleProfile[];
  onRestore: (snapshot: StyleProfile) => void;
}): React.ReactNode {
  const styles = useEditorNoteStyles();
  return (
    <DisclosurePanel title="Revision history" className={styles.root}>
      <ul className="tf-editor-list">
        {history.map((snapshot, index) => (
          <li key={`${snapshot.id}-${snapshot.updatedAt}-${index}`}>
            {formatRevision(snapshot.revision)} — {new Date(snapshot.updatedAt).toLocaleString()}{" "}
            <Button onClick={() => onRestore(snapshot)}>
              {`Restore ${formatRevision(snapshot.revision)}`}
            </Button>
          </li>
        ))}
      </ul>
    </DisclosurePanel>
  );
}
