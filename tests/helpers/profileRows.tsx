/** Draws the profile rows outside their page, closed or with every one open. */
import React from "react";
import { ProfileRowsContext, type ProfileRowsState } from "../../src/taskpane/profile/ProfileRows";
import { PROFILE_ROWS } from "../../src/taskpane/profile/rows";

function state(open: string | null): ProfileRowsState {
  return {
    open,
    onOpen: () => undefined,
    onBack: () => undefined,
    valueOf: () => "",
    changed: new Set(),
  };
}

/** The field itself, and not the information button that shares its label. */
export const CONTROL = { selector: ":not(.fui-InfoButton)" };

/** One drawing for each row, open, so a test of the fields needs no presses. */
export function EveryRowOpen({
  half,
  children,
}: {
  half: "deterministic" | "semantic";
  children: React.ReactNode;
}): React.ReactNode {
  return PROFILE_ROWS.filter((row) => row.half === half).map(({ id }) => (
    <div key={id} data-row={id}>
      <ProfileRowsContext.Provider value={state(id)}>{children}</ProfileRowsContext.Provider>
    </div>
  ));
}

export function RowsClosed({ children }: { children: React.ReactNode }): React.ReactNode {
  return <ProfileRowsContext.Provider value={state(null)}>{children}</ProfileRowsContext.Provider>;
}
