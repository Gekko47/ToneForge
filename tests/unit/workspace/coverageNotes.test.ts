import { describe, expect, it } from "vitest";
import {
  CONSISTENCY_LIMITATION_CODES,
  ConsistencyCoverageSchema,
  type ConsistencyCoverage,
} from "../../../src/analysis/consistency/contracts/report";
import {
  CoverageBlockerSchema,
  DeterministicCoverageSchema,
  SCOPE_KINDS,
  type DeterministicCoverage,
} from "../../../src/analysis/deterministic/contracts";
import {
  TONE_LIMITATION_CODES,
  ToneCoverageSchema,
  type ToneCoverage,
} from "../../../src/analysis/tone/contracts/report";
import {
  styleNotes,
  substanceNotes,
  toneNotes,
} from "../../../src/taskpane/workspace/coverageNotes";

const substance = (extra: Partial<ConsistencyCoverage> = {}): ConsistencyCoverage =>
  ConsistencyCoverageSchema.parse({
    complete: false,
    statementsConsidered: 0,
    statementsTotal: 0,
    comparisonsMade: 0,
    blockOverflowSkipped: 0,
    adjudicationsUsed: 0,
    adjudicationsAvailable: 0,
    perCheck: {},
    limitations: [],
    modelAdjudicated: 0,
    ...extra,
  });
const tone = (extra: Partial<ToneCoverage> = {}): ToneCoverage => ToneCoverageSchema.parse(extra);

const style = (extra: Partial<DeterministicCoverage> = {}): DeterministicCoverage =>
  DeterministicCoverageSchema.parse({ coverageFingerprint: "f", ...extra });

/** Counts with no sentence of their own, and where the reader sees them instead. */
const SUBSTANCE_ELSEWHERE: Readonly<Record<string, string>> = {
  complete: "the warning above the list",
  statementsConsidered: "Examined N of M",
  statementsTotal: "Examined N of M",
  limitations: "one sentence for each code",
  blockOverflowSkipped: "comparison_cap",
  quarantinedClaims: "statement_unusable",
  budgetExceeded: "decision_cap",
  unresolved: "undecided",
  decisionParseFailed: "decision_unreadable",
  confirmationCorroborated: "the confidence phrase on each finding",
  comparisonsMade: "work done, not a limit",
  adjudicationsUsed: "work done, not a limit",
  adjudicationsAvailable: "work done, not a limit",
  modelAdjudicated: "work done, not a limit",
  deterministicResolved: "work done, not a limit",
  decisionAdjudicated: "work done, not a limit",
  gated: "work done, not a limit",
  perCheck: "work done, not a limit",
};
const TONE_ELSEWHERE: Readonly<Record<string, string>> = {
  complete: "the warning above the list",
  eligibleSegments: "Examined N of M",
  segmentsProfiled: "Examined N of M",
  limitations: "one sentence for each code",
  segmentsFailed: "send_failed",
  segmentsUnparseable: "answer_unreadable",
  segmentsSampled: "sampled",
  edgePairCoverageLimited: "sampled",
  adjudicationsSkipped: "not_checked_again",
  adjudicationsCapped: "not_checked_again",
  sectionsWithUnknownFunction: "the purpose shown for each section",
  excludedCharacters: "the scope line",
  excludedByReason: "the scope line",
  eligibleCharacters: "work done, not a limit",
  segmentsCached: "work done, not a limit",
  adjudicationsRun: "work done, not a limit",
};

const STYLE_ELSEWHERE: Readonly<Record<string, string>> = {
  requestedScopes: "Examined N of M",
  examinedScopes: "Examined N of M",
  complete: "the warning above the list",
  coverageFingerprint: "not a count",
  textCharactersExamined: "work done, not a limit",
  paragraphsExamined: "work done, not a limit",
  headingsExamined: "work done, not a limit",
  listsExamined: "work done, not a limit",
  tablesExamined: "work done, not a limit",
  sectionsExamined: "work done, not a limit",
  headersFootersExamined: "work done, not a limit",
};

const INTERNAL =
  /quarantin|adjudicat|claim|candidate|segment|batch|budget|residue|parse|JSON|redact|fallback|deterministic|_|\(s\)|undefined/i;

function plain(sentence: string | undefined): void {
  expect(sentence).toMatch(/^[A-Z0-9].*\.$/);
  expect(sentence).not.toMatch(INTERNAL);
  expect(sentence?.split(/(?<=\.)\s/).every((part) => part.split(" ").length <= 20)).toBe(true);
}

describe("every engine limit has one plain sentence (FE-10)", () => {
  it.each(CONSISTENCY_LIMITATION_CODES.flatMap((code) => [1, 3].map((n) => [code, n] as const)))(
    "Substance: %s, %i",
    (code, count) => {
      const notes = substanceNotes(substance({ limitations: [{ code, count }] }));
      expect(notes).toHaveLength(1);
      plain(notes[0]);
    },
  );

  it.each(TONE_LIMITATION_CODES.flatMap((code) => [1, 3].map((n) => [code, n] as const)))(
    "Tone: %s, %i",
    (code, count) => {
      const notes = toneNotes(tone({ limitations: [{ code, count }] }));
      expect(notes).toHaveLength(1);
      plain(notes[0]);
    },
  );
});

describe("every engine count is on screen, or says where it is (FE-6)", () => {
  it.each(Object.keys(ConsistencyCoverageSchema.shape))("Substance: %s", (key) => {
    if (SUBSTANCE_ELSEWHERE[key] !== undefined) return;
    const notes = substanceNotes(substance({ [key]: 3 }));
    expect(notes, `${key} has no wording`).toHaveLength(1);
    expect(notes[0]).toContain("3");
    plain(notes[0]);
    plain(substanceNotes(substance({ [key]: 1 }))[0]);
  });

  it.each(Object.keys(ToneCoverageSchema.shape))("Tone: %s", (key) => {
    if (TONE_ELSEWHERE[key] !== undefined) return;
    const value = key === "noDominantBaseline" ? ["T1", "T5", "T8"] : 3;
    const notes = toneNotes(tone({ [key]: value }));
    expect(notes, `${key} has no wording`).toHaveLength(1);
    expect(notes[0]).toContain("3");
    plain(notes[0]);
  });

  it.each(Object.keys(DeterministicCoverageSchema.shape))("Style: %s", (key) => {
    if (STYLE_ELSEWHERE[key] !== undefined) return;
    const value = {
      skippedRuleGroups: [{ group: "g", reason: "r" }],
      blockers: [{ scope: "tables", reason: "r", cause: "truncatedAnalysisWindow" }],
      uncheckedReads: ["numbering"],
    }[key] ?? [...SCOPE_KINDS.slice(5)];
    const notes = styleNotes(style({ [key]: value }));
    expect(notes, `${key} has no wording`).toHaveLength(1);
    plain(notes[0]);
  });

  it.each(CoverageBlockerSchema.shape.cause.options)("Style blocker: %s", (cause) => {
    const notes = styleNotes(style({ blockers: [{ scope: "tables", reason: "r", cause }] }));
    expect(notes).toHaveLength(1);
    plain(notes[0]);
  });

  it("names what Word could not give (FE-12)", () => {
    expect(styleNotes(style({ uncheckedReads: ["numbering", "crossReferences"] }))).toEqual([
      "Numbering: not checked, because Word could not provide it.",
      "Cross-references: not checked, because Word could not provide them.",
    ]);
  });

  it("names the sections that were not read, and how to retry", () => {
    const limitations = [
      { code: "section_unread" as const, count: 2, sections: ["Quantum", "Delay"] },
    ];
    expect(substanceNotes(substance({ limitations }))).toEqual([
      "Not read, so not checked: Quantum, Delay. Run Substance again to retry.",
    ]);
  });

  it("tells the second-model results apart (FE-5)", () => {
    const notes = substanceNotes(
      substance({
        confirmationUnavailable: 1,
        confirmationDisagreed: 1,
        disagreedNotShown: 1,
        confirmationUnclear: 1,
        confirmationCapped: 1,
      }),
    );
    expect(new Set(notes).size).toBe(5);
  });

  it("says nothing when there is nothing to say", () => {
    expect(substanceNotes(substance())).toEqual([]);
    expect(toneNotes(tone())).toEqual([]);
  });
});

describe("an area that is only partly protected", () => {
  it("is not called unchecked", () => {
    expect(styleNotes(style({ protectedScopes: ["body"], examinedScopes: ["body"] }))).toEqual([
      "Partly protected, and never changed there: body text.",
    ]);
    expect(styleNotes(style({ protectedScopes: ["tables"], examinedScopes: ["body"] }))).toEqual([
      "Protected by your settings, so not checked: tables.",
    ]);
  });
});
