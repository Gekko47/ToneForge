/** What Substance found about questions, reasons and assumptions, as items and decisions. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ArgumentFinding } from "../../analysis/consistency/contracts/argument";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import { goToQuoted } from "./goToPassage";
import { DISMISSED, SKIPPED, type ReportOutcome } from "./outcome";
import { buildArgumentItems } from "./presenters/argumentItems";
import type { WorkspaceStore } from "./queueStore";
import type { RecheckOutcome } from "./resolutions";
import { stillQuoted } from "./services/recheckService";
import { STATEMENT_EDITED } from "./useSubstanceRecheck";

const NONE: readonly ArgumentFinding[] = [];

export function useArgumentItems(
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  recheckWithAi: (() => void) | undefined,
  onOutcome: ReportOutcome | undefined,
) {
  const findings = report?.argument?.findings ?? NONE;
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set<string>());
  // The caller's functions are new on every render; the items must not rebuild for them.
  const latest = useRef({ recheckWithAi, onOutcome });
  latest.current = { recheckWithAi, onOutcome };
  const canSend = recheckWithAi !== undefined;

  /** Only the words are compared here. Whether they still disagree needs the AI. */
  const recheck = useCallback(async ({ key, places }: ArgumentFinding): Promise<RecheckOutcome> => {
    const same = await stillQuoted(places.flatMap(({ note, text }) => (note ? [] : [text])));
    setEdited((current) => {
      if (current.has(key) !== same) return current;
      const next = new Set(current);
      if (same) next.delete(key);
      else next.add(key);
      return next;
    });
    return same
      ? { status: "open", note: "The words have not changed." }
      : { status: "needsRecheck", note: STATEMENT_EDITED };
  }, []);

  useEffect(() => {
    setEdited(new Set<string>());
    const pending = new Set<string>();
    const check = (): void => {
      const { statuses, notes } = store.getSnapshot();
      findings.forEach((finding) => {
        const { key } = finding;
        const due = statuses[key] === "needsRecheck" && notes[key] !== STATEMENT_EDITED;
        if (!due || pending.has(key)) return;
        pending.add(key);
        void recheck(finding)
          .then(({ status, note }) => store.setStatus(key, status, note))
          // An unreadable document leaves the item waiting, which is accurate.
          .catch(() => undefined)
          .finally(() => pending.delete(key));
      });
    };
    return store.subscribe(check);
  }, [findings, store, recheck]);

  return useMemo(() => {
    const settle = (key: string, status: "acknowledged" | "notAnIssue", text: string): void => {
      store.setStatus(key, status);
      latest.current.onOutcome?.({ key, text, undo: true });
    };
    return buildArgumentItems(findings, {
      goTo: ({ key }, place) => void goToQuoted(place, key, latest.current.onOutcome),
      skip: ({ key }) => settle(key, "acknowledged", SKIPPED),
      accept: ({ key }) => settle(key, "notAnIssue", DISMISSED),
      again: ({ key }) => canSend && edited.has(key),
      sendAgain: () => latest.current.recheckWithAi?.(),
      recheck,
    });
  }, [findings, store, edited, canSend, recheck]);
}
