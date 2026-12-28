/** "2 changes  Undo  [Use now]". Not drawn when nothing has changed. */
import React from "react";
import { Button } from "@fluentui/react-components";
import { StickyActionBar } from "../components/common/StickyActionBar";

export interface ChangesBarProps {
  count: number;
  onUndo: () => void;
  onUse: () => void;
  /** Why the changes cannot be used yet. Shown in place of the count. */
  blocked?: string | null;
}

export function ChangesBar({
  count,
  onUndo,
  onUse,
  blocked = null,
}: ChangesBarProps): React.ReactNode {
  if (count === 0) return null;
  const summaryId = "profile-changes";
  return (
    <StickyActionBar
      summaryId={summaryId}
      summary={blocked ?? `${count} ${count === 1 ? "change" : "changes"}`}
    >
      <Button appearance="subtle" onClick={onUndo}>
        Undo
      </Button>
      <Button
        appearance="primary"
        onClick={onUse}
        disabled={blocked !== null}
        aria-describedby={summaryId}
      >
        Use now
      </Button>
    </StickyActionBar>
  );
}
