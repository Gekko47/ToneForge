/** Re-check Substance items against the document whenever one needs it. */
import { useCallback, useEffect, useRef, useState } from "react";
import { groupConsistencyIssues } from "../../analysis/consistency";
import type {
  ConsistencyIssue,
  ConsistencyReport,
} from "../../analysis/consistency/contracts/report";
import type { WorkspaceStore } from "./queueStore";
import type { RecheckOutcome } from "./resolutions";
import { recheckStatements } from "./services/recheckService";

export const STATEMENT_EDITED =
  "A statement was edited or removed; this cannot be checked locally.";

const OUTCOMES = {
  resolved: { status: "fixed", note: "The two statements now agree." },
  still_conflicting: { status: "open", note: "The two statements still disagree." },
  evidence_changed: { status: "needsRecheck", note: STATEMENT_EDITED },
} as const;

export interface SubstanceRecheck {
  /** Items whose statements changed too much to check without a model. */
  edited: ReadonlySet<string>;
  run: (issue: ConsistencyIssue, key: string) => Promise<RecheckOutcome>;
}

export function useSubstanceRecheck(
  report: ConsistencyReport | null,
  store: WorkspaceStore,
): SubstanceRecheck {
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set<string>());
  const pending = useRef(new Set<string>());

  const run = useCallback<SubstanceRecheck["run"]>(async (issue, key) => {
    const result = await recheckStatements(issue);
    setEdited((current) => {
      if (current.has(key) === (result === "evidence_changed")) return current;
      const next = new Set(current);
      if (result === "evidence_changed") next.add(key);
      else next.delete(key);
      return next;
    });
    return { ...OUTCOMES[result] };
  }, []);

  useEffect(() => {
    if (report === null) return;
    const groups = groupConsistencyIssues(report.issues);
    const check = (): void => {
      const { statuses, notes } = store.getSnapshot();
      groups.forEach((group) => {
        const lead = group.issues[0];
        const due = statuses[group.key] === "needsRecheck" && notes[group.key] !== STATEMENT_EDITED;
        if (lead === undefined || !due || pending.current.has(group.key)) return;
        pending.current.add(group.key);
        void run(lead, group.key)
          .then((outcome) => store.setStatus(group.key, outcome.status, outcome.note))
          // An unreadable document leaves the item waiting, which is accurate.
          .catch(() => undefined)
          .finally(() => pending.current.delete(group.key));
      });
    };
    check();
    return store.subscribe(check);
  }, [report, store, run]);

  return { edited, run };
}
