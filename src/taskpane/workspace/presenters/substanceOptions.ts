/** The decisions offered on a Substance finding. */
import type { ConsistencyIssueGroup } from "../../../analysis/consistency/grouping";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import type { RecheckOutcome, ResolutionOption } from "../resolutions";

export const SUBSTANCE_RESOLUTION_IDS = {
  statementA: "substance-statement-a",
  statementB: "substance-statement-b",
  changeChoice: "substance-change-choice",
  fixMyself: "substance-fix-myself",
  notConflict: "substance-not-conflict",
  goTo: "substance-go-to",
  goToB: "substance-go-to-b",
  makeMatch: "substance-make-match",
  replace: "substance-replace",
  recheckAi: "substance-recheck-ai",
  skip: "substance-skip",
  copySummary: "substance-copy-summary",
  keepName: "substance-keep-name",
} as const;

export type StatementSide = "left" | "right";

/** What the alignment service said about the chosen value. */
export type AlignmentState =
  | { readonly status: "pending" }
  | { readonly status: "refused"; readonly reason: string }
  | {
      readonly status: "ready";
      readonly quote: string;
      readonly originalText: string;
      readonly replacementText: string;
      readonly note: string;
    };

export interface SubstanceItemActions {
  chooseStatement?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Forget the choice between the two statements. */
  changeChoice?: (group: ConsistencyIssueGroup) => void;
  /** Go to the statement that needs changing. */
  fixMyself?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** The one value in each statement, when each has exactly one. */
  values?: (issue: ConsistencyIssue) => readonly [string, string] | null;
  /** The proposal for the chosen value, once asked. */
  alignment?: (group: ConsistencyIssueGroup) => AlignmentState | null;
  notConflict?: (group: ConsistencyIssueGroup) => void;
  goTo?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Write new wording for one statement, after the other was chosen. */
  replace?: (group: ConsistencyIssueGroup, side: StatementSide) => void;
  /** Write the proposed value into the statement that was not kept. */
  makeMatch?: (group: ConsistencyIssueGroup) => void;
  /** The statement the author has decided to keep, if any. */
  chosen?: (group: ConsistencyIssueGroup) => StatementSide | null;
  /** A statement was edited or removed since the report was made. */
  edited?: (group: ConsistencyIssueGroup) => boolean;
  /** Keep the chosen name in the profile; absent when there is no profile. */
  keepName?: (group: ConsistencyIssueGroup, instead: string, kept: string) => void;
  recheckWithAi?: (group: ConsistencyIssueGroup) => void;
  skip?: (group: ConsistencyIssueGroup) => void;
  copySummary?: (group: ConsistencyIssueGroup, summary: string) => void;
  recheck?: (group: ConsistencyIssueGroup) => Promise<RecheckOutcome>;
}

export const UNLOCATABLE_REASON =
  "This statement could not be placed in the document, so there is nothing to go to.";

function disabled(reason: string): Pick<ResolutionOption, "enabled" | "disabledReason"> {
  return { enabled: false, disabledReason: reason };
}

export function leadOf(group: ConsistencyIssueGroup): ConsistencyIssue {
  const lead = group.issues[0];
  if (lead === undefined) throw new Error(`Empty consistency group for ${group.key}`);
  return lead;
}

export function sectionOf(issue: ConsistencyIssue, side: StatementSide): string {
  const section = side === "left" ? issue.evidence.sectionLeft : issue.evidence.sectionRight;
  return section.trim().length > 0
    ? section.trim()
    : side === "left"
      ? "Statement A"
      : "Statement B";
}

const MAX_VALUE = 12;

/** Values name the choices only when both are short and different. */
export function valueLabels(
  issue: ConsistencyIssue,
  actions: SubstanceItemActions,
): readonly [string, string] | null {
  const values = actions.values?.(issue) ?? null;
  if (values === null) return null;
  const [left, right] = values;
  const fits = left.length <= MAX_VALUE && right.length <= MAX_VALUE;
  return fits && left !== right ? values : null;
}

function option(
  input: Pick<ResolutionOption, "id" | "kind" | "label" | "description"> &
    Partial<ResolutionOption>,
  available: boolean,
  disabledReason: string,
): ResolutionOption {
  return { ...input, ...(available ? { enabled: true } : disabled(disabledReason)) };
}

function goToOptions(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  const placed = leadOf(group).ranges !== undefined;
  return (
    [
      [SUBSTANCE_RESOLUTION_IDS.goTo, "Go to statement A", 0],
      [SUBSTANCE_RESOLUTION_IDS.goToB, "Go to statement B", 1],
    ] as const
  ).map(([id, label, passage]) =>
    option(
      {
        id,
        kind: "edit",
        label,
        description: "Move to the statement in the document.",
        placement: "passage",
        passage,
      },
      placed && actions.goTo !== undefined,
      placed ? "Going to the passage is not available in this view." : UNLOCATABLE_REASON,
    ),
  );
}

function chooseOptions(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  const lead = leadOf(group);
  const values = valueLabels(lead, actions);
  return (["left", "right"] as const).map((side, index) => {
    const name = values?.[index] ?? (side === "left" ? "Statement A" : "Statement B");
    const section = sectionOf(lead, side);
    return option(
      {
        id:
          side === "left"
            ? SUBSTANCE_RESOLUTION_IDS.statementA
            : SUBSTANCE_RESOLUTION_IDS.statementB,
        kind: "decide",
        label: `${name}, ${section}, is right`,
        shortLabel: name,
        description: `Keep what ${section} says and change the other statement.`,
      },
      actions.chooseStatement !== undefined,
      "Choosing a statement is not available in this view.",
    );
  });
}

function replaceOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
  chosen: StatementSide,
  placement: "decision" | "quiet",
): ResolutionOption {
  const lead = leadOf(group);
  const other = chosen === "left" ? lead.evidence.right : lead.evidence.left;
  return {
    ...option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.replace,
        kind: "replace",
        label: "Write a replacement",
        description: "Reword the other statement; it is checked here before it is applied.",
        placement,
      },
      actions.replace !== undefined,
      "Writing a replacement is not available in this view.",
    ),
    preview: () => Promise.resolve({ before: other, after: other }),
  };
}

/** Which name goes and which stays, once a statement is chosen. */
export function namesFor(
  issue: ConsistencyIssue,
  chosen: StatementSide,
): { readonly instead: string; readonly kept: string } | null {
  if (issue.names === undefined) return null;
  const [left, right] = issue.names;
  return chosen === "left" ? { instead: right, kept: left } : { instead: left, kept: right };
}

function keepNameOption(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
  chosen: StatementSide,
): ResolutionOption[] {
  const names = namesFor(leadOf(group), chosen);
  if (names === null) return [];
  return [
    option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.keepName,
        kind: "updateStandard",
        label: `Always use “${names.kept}”`,
        description: `Adds it to your profile, and Style lists each “${names.instead}”.`,
        placement: "decision",
      },
      actions.keepName !== undefined,
      "Add a profile to keep one name.",
    ),
  ];
}

/** The footer once a value has been chosen: change it, or edit the other one. */
function chosenOptions(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
  chosen: StatementSide,
): ResolutionOption[] {
  const lead = leadOf(group);
  const other: StatementSide = chosen === "left" ? "right" : "left";
  const changeChoice = option(
    {
      id: SUBSTANCE_RESOLUTION_IDS.changeChoice,
      kind: "decide",
      label: "Change my choice",
      description: "Choose the other statement instead.",
      placement: "quiet",
    },
    actions.changeChoice !== undefined,
    "Changing the choice is not available in this view.",
  );
  const alignment = actions.alignment?.(group) ?? null;
  if (alignment?.status === "ready" && actions.makeMatch !== undefined) {
    const after = alignment.quote.replace(alignment.originalText, alignment.replacementText);
    const change: ResolutionOption = {
      id: SUBSTANCE_RESOLUTION_IDS.makeMatch,
      kind: "apply",
      label: `Change ${sectionOf(lead, other)} to ${alignment.replacementText}`,
      description: alignment.note,
      enabled: true,
      changeCount: 1,
      changes: [{ before: alignment.quote, after, passage: other === "left" ? 0 : 1 }],
      preview: () => Promise.resolve({ before: alignment.quote, after, note: alignment.note }),
    };
    return [change, replaceOption(group, actions, chosen, "quiet"), changeChoice];
  }
  if (alignment?.status === "pending") {
    return [
      option(
        {
          id: SUBSTANCE_RESOLUTION_IDS.makeMatch,
          kind: "decide",
          label: "Preparing the change…",
          description: "Reading the document to prepare the change.",
        },
        false,
        "Reading the document to prepare the change.",
      ),
      changeChoice,
    ];
  }
  return [
    ...keepNameOption(group, actions, chosen),
    option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.fixMyself,
        kind: "edit",
        label: "Fix it myself",
        description: "Go to the other statement and edit it in the document.",
      },
      actions.fixMyself !== undefined,
      "Going to the passage is not available in this view.",
    ),
    replaceOption(group, actions, chosen, "decision"),
    changeChoice,
  ];
}

export function resolutionsFor(
  group: ConsistencyIssueGroup,
  actions: SubstanceItemActions,
): ResolutionOption[] {
  const chosen = actions.chosen?.(group) ?? null;
  const edited = actions.edited?.(group) === true;
  const passage = goToOptions(group, actions);
  const copy = option(
    {
      id: SUBSTANCE_RESOLUTION_IDS.copySummary,
      kind: "decide",
      label: "Copy summary",
      description: "Copy both statements, their locations and what was checked.",
      placement: "about",
    },
    actions.copySummary !== undefined,
    "Copying the summary is not available in this view.",
  );
  const dismiss = [
    option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.notConflict,
        kind: "notIssue",
        label: "Not a conflict",
        description: "Dismiss this as not a real disagreement, for this session.",
        placement: "quiet",
      },
      actions.notConflict !== undefined,
      "Dismissing is not available in this view.",
    ),
    option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.skip,
        kind: "acknowledge",
        label: "Acknowledge and skip",
        description: "Mark this as seen and leave the document unchanged.",
        placement: "quiet",
      },
      actions.skip !== undefined,
      "Acknowledging is not available in this view.",
    ),
  ];
  if (edited) {
    const recheck = option(
      {
        id: SUBSTANCE_RESOLUTION_IDS.recheckAi,
        kind: "edit",
        label: "Re-check with AI",
        description: "Review the document again; unchanged statements are not sent twice.",
      },
      actions.recheckWithAi !== undefined,
      "Re-checking with AI is not available in this view.",
    );
    return [recheck, ...dismiss, ...passage, copy];
  }
  if (chosen !== null) return [...chosenOptions(group, actions, chosen), ...passage, copy];
  return [...chooseOptions(group, actions), ...dismiss, ...passage, copy];
}
