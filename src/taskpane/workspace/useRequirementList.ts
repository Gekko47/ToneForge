/** The requirements checklist: the rules chosen, the rows, and the author's corrections. */
import { useMemo, useState } from "react";
import { checkRequirements } from "../../analysis/requirements/checkRequirements";
import { RULE_SOURCES } from "../../analysis/requirements/rules";
import type { DocumentStructure } from "../../analysis/structure";
import { REPORT_RULE_SETS } from "../../core/domain/reportRules";
import { loadState } from "../../core/state/persistence";
import { persistState, usePersistedState } from "../state/usePersistedState";
import type { RequirementListProps, RequirementRow } from "./components/RequirementList";
import { goToPassage } from "./goToPassage";
import { placeFinding } from "./placeFinding";
import type { ReportOutcome } from "./outcome";

export function useRequirementList(
  structure: DocumentStructure | null,
  onOutcome: ReportOutcome,
): RequirementListProps {
  const chosen = usePersistedState().settings.reportRules;
  /* Session only: a correction belongs to this document, and the choice of rules does not. */
  const [corrected, setCorrected] = useState<Readonly<Record<string, boolean>>>({});
  const results = useMemo(
    () => (structure === null ? [] : checkRequirements(structure, chosen ?? [])),
    [structure, chosen],
  );
  return {
    sets: REPORT_RULE_SETS.map((id) => ({
      id,
      name: RULE_SOURCES[id].name,
      version: RULE_SOURCES[id].version,
      chosen: chosen?.includes(id) === true,
    })),
    onChoose: (id, on) => {
      const state = loadState();
      const now = state.settings.reportRules ?? [];
      const reportRules = REPORT_RULE_SETS.filter((set) => (set === id ? on : now.includes(set)));
      persistState({ ...state, settings: { ...state.settings, reportRules } });
    },
    rows: results.map(
      ({ id, label, rules, state, onlyIf, place, missing = [] }): RequirementRow => {
        const own = corrected[id];
        const changed = own !== undefined && own !== (state === "found");
        return {
          id,
          label,
          rules,
          state: changed ? (own ? "found" : "notFound") : state,
          onlyIf,
          text: changed ? undefined : place?.text,
          missing: changed ? [] : missing,
          own: changed,
        };
      },
    ),
    goTo: (id) => {
      const result = results.find((entry) => entry.id === id);
      if (result?.place === undefined) return;
      const finding = placeFinding(`requirements.${id}`, result.label, result.place);
      void goToPassage(finding, id, onOutcome, true);
    },
    onCorrect: (id, isThere) => setCorrected((before) => ({ ...before, [id]: isThere })),
  };
}
