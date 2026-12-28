/** What every typography check is built from. */

import { v4 as uuidv4 } from "uuid";
import type { Finding, Range, Severity } from "../core/domain/Finding";

/**
 * Which profile field each finding category is a statement about.
 *
 * Spec §12: a finding names the profile field that produced it, and §13 groups
 * findings by that field. One entry per category rather than a `profilePath`
 * argument at each of the twenty-eight call sites, because the mapping is a
 * property of the rule rather than of any individual detection — a reader can
 * audit the whole thing in one place, and a site that forgot the field is a
 * category missing from this table rather than a silent omission.
 *
 * `typography.whitespace` and `typography.punctuation` are deliberately absent:
 * each covers several settings, and the check that produces them passes the
 * specific field explicitly. A single path for either would claim a finding came
 * from `typography.normaliseWhitespace` when the profile's
 * `typography.flagTabs` is what fired, and grouping on that key would put a tab
 * in the same batch as a doubled space.
 */
const CATEGORY_PROFILE_PATHS: Readonly<Record<string, string>> = {
  "typography.emDash": "typography.emDash",
  "typography.enDashSpacing": "typography.enDashSpacing",
  "typography.doubleQuotes": "typography.doubleQuotes",
  "typography.singleQuotes": "typography.singleQuotes",
  "typography.apostrophes": "typography.apostrophes",
  "typography.decimalSeparator": "typography.decimalSeparator",
  "typography.thousandsSeparator": "typography.thousandsSeparator",
  "typography.ellipsis": "typography.ellipsis",
};

/** Find all matches of a global regex with their character offsets. */
export function findMatches(text: string, regex: RegExp): { start: number; end: number }[] {
  const results: { start: number; end: number }[] = [];
  [...text.matchAll(regex)].forEach((m) => {
    const index = m.index;
    const matched = m[0];
    if (index === undefined || matched === undefined) return;
    results.push({ start: index, end: index + matched.length });
  });
  return results;
}

export function makeFinding(params: {
  category: string;
  range: Range;
  message: string;
  severity: Severity;
  evidence: string;
  expected?: string;
  /** Overrides the table, for the categories that cover several settings. */
  profilePath?: string;
}): Finding {
  const profilePath = params.profilePath ?? CATEGORY_PROFILE_PATHS[params.category];
  if (profilePath === undefined) {
    /*
     * Thrown rather than defaulted.
     *
     * The alternative is a finding with no declared origin, which the engine
     * accepts and the §11 audit cannot see past: it groups on the category, the
     * UI cannot say which setting fired, and the failure is a report that looks
     * complete. A missing table entry is a coding error and belongs at the point
     * it is made.
     */
    throw new Error(`typography: no profile field declared for category "${params.category}"`);
  }
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: params.category,
    range: params.range,
    message: params.message,
    severity: params.severity,
    evidence: params.evidence,
    confidence: 1,
    ruleId: params.category,
    nodeIds: [],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: params.evidence,
    ...(params.expected === undefined ? {} : { expected: params.expected }),
    precondition: { kind: "text", expectedText: params.evidence },
    deterministic: {
      profilePath,
      actual: params.evidence,
      ...(params.expected === undefined ? {} : { expected: params.expected }),
      // One key per profile field: every occurrence of an em-dash finding wants
      // the same replacement, so a group is exactly "this setting, everywhere".
      occurrenceGroupKey: profilePath,
      safeBatchKey: profilePath,
      // Typography corrections are character substitutions the profile asked for
      // by name, so one is never structurally ambiguous. This is the assertion
      // §13 requires before `Approve all` may be offered at all.
      correctionAvailable: true,
    },
  };
}
