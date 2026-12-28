/** Put the lifted consistency report into the queue and act on its cards. */
import { useCallback, useEffect, useRef, useState } from "react";
import { preferredTermPatch } from "../../core/domain/preferredTerm";
import type { Finding } from "../../core/domain/Finding";
import {
  groupConsistencyIssues,
  toFinding,
  type ConsistencyIssueGroup,
} from "../../analysis/consistency";
import type {
  ConsistencyIssue,
  ConsistencyReport,
} from "../../analysis/consistency/contracts/report";
import { quotedValues } from "../../analysis/consistency/verification/valueReparse";
import { goToFinding } from "../findingNavigation";
import { goToPassage } from "./goToPassage";
import { copyText } from "./copyText";
import { useArgumentItems } from "./useArgumentItems";
import { DISMISSED, SKIPPED, type ReportOutcome } from "./outcome";
import { isArgument } from "./presenters/argumentItems";
import { buildSubstanceItems, leadOf, type StatementSide } from "./presenters/substanceItems";
import type { WorkspaceStore } from "./queueStore";
import type { ReviewItem } from "./reviewItem";
import type { ResolutionOption } from "./resolutions";
import { useSubstanceReplacement, type SubstanceReplacement } from "./useSubstanceReplacement";
import type { AdoptProfile } from "./useProfileAdoption";
import { useValueAlignment } from "./useValueAlignment";
import { useSubstanceRecheck } from "./useSubstanceRecheck";

/** Where one statement is; the engine names no side, so the author's click does. */
function statementTarget(issue: ConsistencyIssue, side: StatementSide): Finding | undefined {
  const suggestedNodeId = issue.nodeIds[side === "left" ? 0 : 1];
  if (suggestedNodeId === undefined) return undefined;
  return toFinding({ ...issue, suggestedNodeId }, () => crypto.randomUUID());
}

export interface SubstanceQueue {
  dispatch: (item: ReviewItem, resolution: ResolutionOption, note?: string) => void;
  replacement: SubstanceReplacement;
}

/** The one quoted value in each statement, when each has exactly one. */
function valuesOf(issue: ConsistencyIssue): readonly [string, string] | null {
  const [left, ...moreLeft] = quotedValues(issue.evidence.left);
  const [right, ...moreRight] = quotedValues(issue.evidence.right);
  if (left === undefined || right === undefined) return null;
  return moreLeft.length > 0 || moreRight.length > 0 ? null : [left.raw, right.raw];
}

export function useSubstanceItems(
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  recheckWithAi?: () => void,
  onOutcome?: ReportOutcome,
  adoptProfile?: AdoptProfile,
): SubstanceQueue {
  const { edited, run: recheckNow } = useSubstanceRecheck(report, store);
  const replacement = useSubstanceReplacement(store, onOutcome);
  const alignment = useValueAlignment(store, onOutcome);
  const { states, propose, apply, forget } = alignment;
  const argument = useArgumentItems(report, store, recheckWithAi, onOutcome);
  // The caller's functions are new on every render; the items must not rebuild for them.
  const recheckWithAiRef = useRef(recheckWithAi);
  recheckWithAiRef.current = recheckWithAi;
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const adoptRef = useRef(adoptProfile);
  adoptRef.current = adoptProfile;
  const canAdopt = adoptProfile !== undefined;
  const canRecheckWithAi = recheckWithAi !== undefined;
  const [chosen, setChosen] = useState<Readonly<Record<string, StatementSide>>>({});
  const note = useRef<string | undefined>(undefined);
  const dispatchRef = useRef<SubstanceQueue["dispatch"]>(() => undefined);
  const openReplacement = replacement.open;

  useEffect(() => {
    if (report === null) {
      store.clear("substance");
      return;
    }
    const goTo = (group: ConsistencyIssueGroup, side: StatementSide): void => {
      const target = statementTarget(leadOf(group), side);
      if (target !== undefined) void goToPassage(target, group.key, outcomeRef.current);
    };
    const presenter = buildSubstanceItems(groupConsistencyIssues(report.issues), {
      chosen: (group) => chosen[group.key] ?? null,
      values: valuesOf,
      alignment: (group) => states[group.key] ?? null,
      chooseStatement: (group, side) => {
        const correct = side === "left" ? "A" : "B";
        const toFix = side === "left" ? "B" : "A";
        setChosen((current) => ({ ...current, [group.key]: side }));
        store.setStatus(
          group.key,
          "open",
          `Statement ${correct} is correct; fix Statement ${toFix}.`,
        );
        propose(group.key, leadOf(group), side);
      },
      changeChoice: (group) => {
        setChosen((current) => {
          const next = { ...current };
          delete next[group.key];
          return next;
        });
        forget(group.key);
      },
      fixMyself: goTo,
      makeMatch: (group) => apply(group.key),
      notConflict: (group) => {
        store.setStatus(group.key, "notAnIssue", "Not a conflict.");
        outcomeRef.current?.({ key: group.key, text: DISMISSED, undo: true });
      },
      edited: (group) => edited.has(group.key),
      ...(canAdopt
        ? {
            keepName: (group, instead, kept) =>
              adoptRef.current?.(
                group.key,
                preferredTermPatch(instead, kept),
                `“${kept}” is kept. Style lists each “${instead}”.`,
              ),
          }
        : {}),
      ...(canRecheckWithAi ? { recheckWithAi: () => recheckWithAiRef.current?.() } : {}),
      recheck: (group) => recheckNow(leadOf(group), group.key),
      goTo,
      replace: (group, side) => {
        const lead = leadOf(group);
        const [excerpt, keep] =
          side === "left"
            ? [lead.evidence.left, lead.evidence.right]
            : [lead.evidence.right, lead.evidence.left];
        openReplacement(
          {
            key: group.key,
            excerpt,
            keep,
            ...(lead.suggestedText === undefined ? {} : { possibleWording: lead.suggestedText }),
          },
          async () => {
            const target = statementTarget(lead, side);
            if (target !== undefined) await goToFinding(target);
          },
        );
      },
      skip: (group) => {
        store.setStatus(group.key, "acknowledged", note.current);
        outcomeRef.current?.({ key: group.key, text: SKIPPED, undo: true });
      },
      copySummary: (_group, summary) => {
        void copyText(summary);
      },
    });
    dispatchRef.current = (item, resolution) =>
      (isArgument(item) ? argument : presenter).onResolution(item, resolution);
    store.setItems("substance", [...presenter.items, ...argument.items]);
  }, [
    report,
    store,
    chosen,
    states,
    edited,
    recheckNow,
    canAdopt,
    canRecheckWithAi,
    openReplacement,
    propose,
    apply,
    forget,
    argument,
  ]);

  const dispatch = useCallback<SubstanceQueue["dispatch"]>((item, resolution, typed) => {
    note.current = typed;
    dispatchRef.current(item, resolution);
  }, []);

  return { dispatch, replacement };
}
