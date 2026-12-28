/**
 * What an engine's limits and counts say on screen.
 *
 * Engines report codes and counts; every word the author reads is here. The
 * tables are typed by code, so a new code does not compile until it has a
 * sentence, and `coverageNotes.test.ts` fails if a new count has neither a
 * sentence nor a recorded reason for leaving it out.
 */
import type { ArgumentReport } from "../../analysis/consistency/contracts/argument";
import type {
  ConsistencyCoverage,
  ConsistencyLimitation,
  ConsistencyReport,
} from "../../analysis/consistency/contracts/report";
import type {
  CoverageBlocker,
  DeterministicCoverage,
  FigureCoverage,
  NoteCoverage,
  ScopeKind,
  SourceCoverage,
} from "../../analysis/deterministic/contracts";
import type { UncheckedRead } from "../../analysis/analysisContext";
import type { LocalToneReport } from "../../analysis/tone/local/localTone";
import type { ToneCoverage, ToneLimitation } from "../../analysis/tone/contracts/report";

/** "1 passage was", "3 passages were". */
function many(count: number, noun: string, verb?: readonly [string, string]): string {
  const [one, more] = verb ?? ["", ""];
  const phrase = count === 1 ? `1 ${noun} ${one}` : `${count} ${noun}s ${more}`;
  return phrase.trimEnd();
}

const WAS = ["was", "were"] as const;
const IS = ["is", "are"] as const;

const SUBSTANCE_LIMITS: Readonly<
  Record<ConsistencyLimitation["code"], (limit: ConsistencyLimitation) => string>
> = {
  no_provider: () =>
    "No AI provider is connected, so nothing was compared. Connect one in Settings.",
  sending_not_allowed: () => "You have not allowed text to be sent, so nothing was compared.",
  section_unread: ({ count, sections = [] }) =>
    `Not read, so not checked: ${sections.join(", ") || many(count, "section")}. Run Substance again to retry.`,
  statement_unusable: ({ count }) =>
    `${many(count, "statement", WAS)} left out because the AI's answer could not be used.`,
  comparison_cap: ({ count }) =>
    `${many(count, "comparison", WAS)} not made because one subject has too many statements.`,
  decision_cap: ({ count }) =>
    `${many(count, "comparison", WAS)} not made because the review reached its limit.`,
  undecided: ({ count }) => `${many(count, "comparison")} could not be settled either way.`,
  no_decision_model: () =>
    "No AI model is set to settle unclear comparisons. Choose one in Settings.",
  decision_failed: () =>
    "The AI provider stopped answering before unclear comparisons were settled. Run Substance again.",
  decision_unreadable: () =>
    "The AI's answer could not be read. Run Substance again, or choose another model.",
  argument_unanswered: ({ count }) =>
    `${many(count, "comparison")} of questions, reasons or assumptions got no usable answer. Run Substance again to retry.`,
  argument_cap: ({ count }) =>
    `${many(count, "comparison", WAS)} of questions, reasons or assumptions not made because the review reached its limit.`,
};

type SubstanceCount = Extract<
  keyof ConsistencyCoverage,
  | "reviewBandSuppressed"
  | "unverifiedEvidence"
  | "valueReparseOverrides"
  | "confirmationUnavailable"
  | "confirmationDisagreed"
  | "disagreedNotShown"
  | "confirmationUnclear"
  | "confirmationCapped"
>;

const SUBSTANCE_COUNTS: Readonly<Record<SubstanceCount, (count: number) => string>> = {
  reviewBandSuppressed: (count) =>
    `${many(count, "possible conflict", WAS)} too uncertain to show.`,
  unverifiedEvidence: (count) =>
    `${many(count, "possible conflict")} could not be verified and ${count === 1 ? "is" : "are"} not shown.`,
  valueReparseOverrides: (count) =>
    `${many(count, "conflict", IS)} shown as not confirmed because the two values may be the same.`,
  confirmationUnavailable: (count) =>
    `No second model was available to check ${many(count, "conflict")}.`,
  confirmationDisagreed: (count) => `A second model disagreed on ${many(count, "conflict")}.`,
  disagreedNotShown: (count) =>
    `${many(count, "possible conflict", IS)} not shown because a second model disagreed and the statements share few words.`,
  confirmationUnclear: (count) => `A second model could not tell on ${many(count, "conflict")}.`,
  confirmationCapped: (count) =>
    `${many(count, "conflict", WAS)} not checked by a second model because the review reached its limit.`,
};

export function substanceNotes(coverage: ConsistencyCoverage): string[] {
  const counts = Object.entries(SUBSTANCE_COUNTS).flatMap(([key, say]) => {
    const count = coverage[key as SubstanceCount] ?? 0;
    return count > 0 ? [say(count)] : [];
  });
  return [...coverage.limitations.map((limit) => SUBSTANCE_LIMITS[limit.code](limit)), ...counts];
}

/** Questions, reasons, assumptions and notes, whether or not anything was found. */
export function argumentNotes(argument: ArgumentReport | undefined): string[] {
  if (argument === undefined) return [];
  const { questions, opinions, assumptions, notes } = argument;
  const answered = questions.filter(({ state }) => state === "answered").length;
  return [
    questions.length === 0
      ? "Questions: none were found in your instructions."
      : `Questions: ${answered} of ${questions.length} have an answer.`,
    `Reasons were looked for behind ${many(opinions, "opinion")}, and ${many(assumptions.length, "assumption", WAS)} followed.`,
    ...(notes.sent === 0
      ? []
      : [
          `Explanatory notes: ${notes.compared} of ${notes.sent} were compared with their sentence.`,
        ]),
  ];
}

/** The consistency projection Troubleshooting reads. */
export function consistencyPanelSummary(result: ConsistencyReport | null) {
  if (result === null) return null;
  return {
    usedModel: result.usedModel,
    complete: result.coverage.complete,
    limitations: substanceNotes(result.coverage),
    unresolved: result.coverage.unresolved,
    decisionParseFailed: result.coverage.decisionParseFailed,
  };
}

const TONE_LIMITS: Readonly<Record<ToneLimitation["code"], (count: number) => string>> = {
  cancelled: () => "The review was stopped before it finished. Run Tone again to read the rest.",
  sampled: (count) => `Only a sample was read: ${many(count, "passage")} from across the document.`,
  too_short: (count) => `${many(count, "passage", WAS)} too short to judge.`,
  send_failed: (count) =>
    `${many(count, "passage")} could not be sent to the AI provider. Run Tone again to retry.`,
  answer_unreadable: (count) =>
    `The AI's answer could not be read for ${many(count, "passage")}. Run Tone again to retry.`,
  quote_not_found: (count) =>
    `${many(count, "quote", WAS)} dropped because the words did not match the document.`,
  answer_cut_short: (count) => `${many(count, "answer", WAS)} cut short and asked for again.`,
  minor_not_listed: (count) => `${many(count, "smaller difference", IS)} not listed.`,
  not_checked_again: (count) => `${many(count, "difference", WAS)} not checked a second time.`,
  measurement_kept: (count) =>
    `The AI disagreed with a measurement in ${many(count, "passage")}. The measurement was kept.`,
  statements_not_read: (count) =>
    `The AI did not check ${many(count, "statement")} for opinion or certainty.`,
};

export function toneNotes(coverage: ToneCoverage): string[] {
  const notes = coverage.limitations.map(({ code, count }) => TONE_LIMITS[code](count));
  if (coverage.sectionsOmitted > 0) {
    notes.push(`${many(coverage.sectionsOmitted, "section", WAS)} left out of the sample.`);
  }
  const mixed = coverage.noDominantBaseline.length;
  if (mixed > 0) {
    notes.push(
      `The document has no clear norm for ${mixed} tone ${mixed === 1 ? "quality" : "qualities"}, so nothing was compared on ${mixed === 1 ? "it" : "them"}.`,
    );
  }
  if (coverage.adjudicationsDismissed > 0) {
    notes.push(
      `${many(coverage.adjudicationsDismissed, "difference", WAS)} dropped after a second look.`,
    );
  }
  return notes;
}

const SCOPES: Readonly<Record<ScopeKind, string>> = {
  body: "body text",
  headings: "headings",
  lists: "lists",
  tables: "tables",
  sections: "sections",
  headersFooters: "headers and footers",
  textBoxes: "text boxes",
  fields: "fields",
  contentControls: "content controls",
  shapes: "shapes",
};

const STYLE_CAUSES: Readonly<Record<CoverageBlocker["cause"], (scopes: string) => string>> = {
  unsupportedByHost: (scopes) => `This version of Word could not provide: ${scopes}.`,
  excludedByPolicy: (scopes) => `Left out by your settings: ${scopes}.`,
  protected: (scopes) => `Protected by your settings, so not checked: ${scopes}.`,
  truncatedAnalysisWindow: () => "The document is too long, so only the first part was checked.",
};

const UNCHECKED_READS: Readonly<Record<UncheckedRead, string>> = {
  numbering: "Numbering: not checked, because Word could not provide it.",
  crossReferences: "Cross-references: not checked, because Word could not provide them.",
};

export function styleNotes(coverage: DeterministicCoverage): string[] {
  const causes = Object.keys(STYLE_CAUSES) as CoverageBlocker["cause"][];
  const scopes: Partial<Record<CoverageBlocker["cause"], readonly ScopeKind[]>> = {
    unsupportedByHost: coverage.unsupportedScopes,
    excludedByPolicy: coverage.excludedScopes,
    // An area that was read holds only some protected text; saying it went unchecked is untrue.
    protected: coverage.protectedScopes.filter((scope) => !coverage.examinedScopes.includes(scope)),
  };
  const partly = coverage.protectedScopes.filter((scope) =>
    coverage.examinedScopes.includes(scope),
  );
  const notes = causes.flatMap((cause) => {
    const blocked = coverage.blockers.filter((blocker) => blocker.cause === cause);
    const named = new Set([...(scopes[cause] ?? []), ...blocked.map(({ scope }) => scope)]);
    return named.size === 0
      ? []
      : [STYLE_CAUSES[cause]([...named].map((scope) => SCOPES[scope]).join(", "))];
  });
  if (partly.length > 0) {
    notes.push(
      `Partly protected, and never changed there: ${partly.map((scope) => SCOPES[scope]).join(", ")}.`,
    );
  }
  notes.push(...coverage.uncheckedReads.map((read) => UNCHECKED_READS[read]));
  const groups = coverage.skippedRuleGroups.length;
  if (groups > 0) {
    notes.push(
      `${many(groups, "group")} of checks ${groups === 1 ? "needs" : "need"} a Style profile.`,
    );
  }
  return notes;
}

/** The part of Tone that needs no AI. */
export function localToneNotes(report: LocalToneReport): string[] {
  const { paragraphs, unnamedSections, noNorm } = report;
  if (paragraphs === 0) return ["On this computer: no paragraphs of prose were found."];
  const notes = [
    `On this computer: ${many(paragraphs, "paragraph")} compared for loaded words, opinion and fact, certainty and sudden changes.`,
  ];
  if (unnamedSections > 0) {
    notes.push(
      `The purpose of ${many(unnamedSections, "section")} was not clear from the heading, so opinion was not questioned there as out of place.`,
    );
  }
  if (noNorm > 0) {
    notes.push(
      `The document has no usual form for ${noNorm} measured tone ${noNorm === 1 ? "quality" : "qualities"}, so nothing was compared on ${noNorm === 1 ? "it" : "them"}.`,
    );
  }
  return notes;
}

/** The part of Substance that needs no AI. */
export function figureNotes(figures: FigureCoverage): string[] {
  const { dates, sums, tableTotals, unread } = figures;
  const none = dates + sums + tableTotals === 0;
  const notes = [
    none
      ? "On this computer: no dates or sums were found to work out again."
      : `On this computer: ${many(dates, "date")}, ${many(sums, "sum")} and ${many(tableTotals, "table total")} worked out again.`,
  ];
  if (unread > 0) {
    notes.push(
      `${many(unread, "sum", WAS)} not checked, because the working could be read more than one way.`,
    );
  }
  return notes;
}

export function sourceNotes(sources: SourceCoverage | undefined): string[] {
  if (sources === undefined) return [];
  if (sources.status === "partial") {
    return ["Sources: not compared with the list, because the document is too long to read whole."];
  }
  if (sources.status === "none") return ["Sources: this report has no list of documents."];
  const unread =
    sources.unread === 0
      ? ""
      : ` ${many(sources.unread, "source", WAS)} not compared: books, cases and web pages, or entries with no exhibit number or date.`;
  return [`Sources: ${many(sources.compared, "listed document")} compared with the text.${unread}`];
}

/** The label of the switch, which this sentence sends the author to. */
export const NOTE_SWITCH = "Check footnotes against the text";

/** What became of the footnotes and endnotes. */
export function footnoteNotes(notes: NoteCoverage | undefined, hasProfile: boolean): string[] {
  if (notes === undefined) return [];
  if (notes.status === "off") {
    // With a profile, the switch itself is beside this line.
    return hasProfile
      ? ["Footnotes: not checked."]
      : [`Footnotes: not checked. Add a profile, then turn on \u201c${NOTE_SWITCH}\u201d.`];
  }
  if (notes.status === "unavailable") {
    return ["Footnotes: not checked, because Word could not provide them."];
  }
  if (notes.read === 0) return ["Footnotes: none in this document."];
  const counts = [
    `${notes.matches} ${notes.matches === 1 ? "matches" : "match"}`,
    `${notes.differs} ${notes.differs === 1 ? "differs" : "differ"}`,
    `${notes.unclear} could not be compared`,
  ];
  const unknown =
    notes.unidentified === 0 ? "" : ` The purpose of ${notes.unidentified} was not recognised.`;
  return [`Footnotes and endnotes: ${notes.read} read. ${counts.join(", ")}.${unknown}`];
}
