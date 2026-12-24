/** The decisions offered on a Substance card. */
import type { ConsistencyIssueGroup } from "../../../analysis/consistency/grouping";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import type { RecheckOutcome, ResolutionOption } from "../resolutions";

export const SUBSTANCE_RESOLUTION_IDS = {
  statementA: "substance-statement-a",
  statementB: "substance-statement-b",
  investigate: "substance-investigate",
  notConflict: "substance-not-conflict",
  goTo: "substance-go-to",
  goToB: "substance-go-to-b",
  makeMatch: "substance-make-match",
  replace: "substance-replace",
  recheckAi: "substance-recheck-ai",
  skip: "substance-skip",
  copySummary: "substance-copy-summary",
} as const;

export type StatementSide = "left" | "right";

export interface SubstanceItemActions {
  chooseStatement?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  investigate?: (group: ConsistencyIssueGroup) => void;
  notConflict?: (group: ConsistencyIssueGroup) => void;
  goTo?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Write new wording for one statement, after the other was chosen. */
  replace?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Propose changing the value of the statement that was not kept. */
  makeMatch?: (group: ConsistencyIssueGroup, keep: StatementSide) => void;
  /** The statement the author has decided to keep, if any. */
  chosen?: (group: ConsistencyIssueGroup) => StatementSide | null;
  /** A statement was edited or removed since the report was made. */
  edited?: (group: ConsistencyIssueGroup) => boolean;
  recheckWithAi?: (group: ConsistencyIssueGroup) => void;
  skip?: (group: ConsistencyIssueGroup) => void;
  copySummary?: (group: ConsistencyIssueGroup, summary: string) => void;
  recheck?: (group: ConsistencyIssueGroup) => Promise<RecheckOutcome>;
}

export const UNLOCATABLE_REASON =
  "This statement could not be placed in the document, so there is nothing to go to.";
export const CHOOSE_FIRST = "Choose which statement is correct first.";

function disabled(reason: string): Pick<ResolutionOption, "enabled" | "disabledReason"> {
  return { enabled: false, disabledReason: reason };
}

export function leadOf(group: ConsistencyIssueGroup): ConsistencyIssue {
  const lead = group.issues[0];
  if (lead === undefined) throw new Error(`Empty consistency group for ${group.key}`);
  return lead;
}

function decisionOption(
  id: string,
  kind: ResolutionOption["kind"],
  label: string,
  description: string,
  disabledReason: string,
  available: boolean,
): ResolutionOption {
  return {
    id,
    kind,
    label,
    description,
    ...(available ? { enabled: true } : disabled(disabledReason)),
  };
}

function goToOption(
  id: string,
  label: string,
  placed: boolean,
  actions: SubstanceItemActions,
): ResolutionOption {
  return decisionOption(
    id,
    "edit",
    label,
    "Move to the statement in the document.",
    placed ? "Going to the passage is not available in this view." : UNLOCATABLE_REASON,
    placed && actions.goTo !== undefined,
  );
}

function replaceOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption {
  const chosen = actions.chosen?.(group) ?? null;
  const lead = leadOf(group);
  const other = chosen === "left" ? lead.evidence.right : lead.evidence.left;
  return {
    ...decisionOption(
      SUBSTANCE_RESOLUTION_IDS.replace,
      "replace",
      "Write a replacement",
      "Reword the other statement; it is checked here before it is applied.",
      chosen === null ? CHOOSE_FIRST : "Writing a replacement is not available in this view.",
      chosen !== null && actions.replace !== undefined,
    ),
    preview: () => Promise.resolve({ before: other, after: other }),
  };
}

function makeMatchOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption {
  const chosen = actions.chosen?.(group) ?? null;
  const verified = (leadOf(group).verification?.tier ?? "possible") !== "possible";
  const reason = !verified
    ? "This difference is not confirmed, so there is nothing to copy across."
    : chosen === null
      ? CHOOSE_FIRST
      : "Changing the value is not available in this view.";
  return decisionOption(
    SUBSTANCE_RESOLUTION_IDS.makeMatch,
    "edit",
    "Make this match",
    "Preview changing only the value in the other statement.",
    reason,
    verified && chosen !== null && actions.makeMatch !== undefined,
  );
}

function aiRecheckOptions(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  if (actions.edited?.(group) !== true) return [];
  return [
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.recheckAi,
      "edit",
      "Re-check with AI",
      "Review the document again; unchanged statements are not sent to the model twice.",
      "Re-checking with AI is not available in this view.",
      actions.recheckWithAi !== undefined,
    ),
  ];
}

export function resolutionsFor(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  const { ranges } = leadOf(group);
  return [
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.statementA,
      "decide",
      "Statement A",
      "Treat statement A as correct and mark statement B to fix.",
      "Choosing a statement is not available in this view.",
      actions.chooseStatement !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.statementB,
      "decide",
      "Statement B",
      "Treat statement B as correct and mark statement A to fix.",
      "Choosing a statement is not available in this view.",
      actions.chooseStatement !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.investigate,
      "decide",
      "Neither: investigate",
      "Keep this open with a note so you can check the source yourself.",
      "Keeping this open is not available in this view.",
      actions.investigate !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.notConflict,
      "notIssue",
      "Not a conflict",
      "Dismiss this as not a real disagreement and record why.",
      "Dismissing is not available in this view.",
      actions.notConflict !== undefined,
    ),
    goToOption(SUBSTANCE_RESOLUTION_IDS.goTo, "Go to statement A", ranges !== undefined, actions),
    goToOption(SUBSTANCE_RESOLUTION_IDS.goToB, "Go to statement B", ranges !== undefined, actions),
    makeMatchOption(group, actions),
    ...aiRecheckOptions(group, actions),
    replaceOption(group, actions),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.skip,
      "acknowledge",
      "Acknowledge and skip",
      "Mark this as seen and leave the document unchanged.",
      "Acknowledging is not available in this view.",
      actions.skip !== undefined,
    ),
    decisionOption(
      SUBSTANCE_RESOLUTION_IDS.copySummary,
      "decide",
      "Copy summary",
      "Copy both statements, their locations and what was checked.",
      "Copying the summary is not available in this view.",
      actions.copySummary !== undefined,
    ),
  ];
}
