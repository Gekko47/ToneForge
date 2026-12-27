/**
 * Spec §4.2 language-convention rules.
 *
 * Everything about the words themselves: which terms the house uses, how
 * capitalisation is applied, which abbreviations may appear, how numbers, dates,
 * currency and units are written. Pure — no Office, no LLM, no UI, so every rule
 * here is unit-testable with a string and a profile.
 *
 * **Why this is a new module rather than an extension of `houseStyle.ts`.**
 * The legacy scanner reads a flat record where every finding has the same shape:
 * a term, a replacement, a severity. Spec §4.2 asks for rules that carry
 * case-sensitivity, word-boundary behaviour, a severity, and a scope that can
 * restrict them to one section or style — none of which the flat record can
 * express. Adding them to the existing signature would have meant a rule
 * carrying per-rule options through a per-profile parameter, which is the shape
 * that lets one rule's option silently apply to another's findings.
 *
 * **What these rules do not do.** None of them decides what a sentence *means*.
 * A date rule reports the shape it found and the shape the profile wants; it
 * never resolves which day a period refers to. That is Semantic Review's job,
 * and a deterministic rule answering it would be guessing. The same applies to
 * figures: nothing here rounds, abbreviates or reorders a number, because a
 * figure is the one thing a formatting tool must not alter.
 *
 * Boundary rule: this module may import `core/domain` and `shared/utils` only.
 */

import { v4 as uuidv4 } from "uuid";
import type { Finding, Range, Severity } from "../core/domain/Finding";
import type {
  CapitalisationProfile,
  DateShapeId,
  LanguageConventionProfile,
  TerminologyRule,
} from "../core/domain/StyleProfile";
import { DATE_SHAPE_LABELS, LOCALE_DATE_SHAPES } from "../core/domain/StyleProfile";
import { isIdentifierRangeContext } from "../shared/utils/rangeContext";
import { isColumnSymbol, mayBeDate, unpairedMarks } from "../shared/utils/marks";
import { MONTH_NAMES, monthNumber } from "../shared/utils/text";
/** A heading, used to resolve a rule scoped to one section. */
export interface SectionMark {
  /** The offset the heading's own text starts at. */
  readonly start: number;
  /** The heading's text. */
  readonly text: string;
}

export interface LanguageCheckOptions {
  text: string;
  rules: LanguageConventionProfile;
  /**
   * Per-paragraph style names, keyed by paragraph start offset.
   *
   * A terminology rule scoped to `withinStyle` cannot be evaluated without
   * knowing which style each occurrence sits in, and a text-only scanner has no
   * way to know. A rule with no style scope ignores this entirely, so the
   * common case costs nothing.
   */
  styleByStart?: ReadonlyMap<number, string>;
  /**
   * Headings in document order, for a rule scoped to one section.
   *
   * A profile with a section-scoped rule and no marks cannot evaluate it, so the
   * rule stays silent rather than firing everywhere.
   */
  sectionHeads?: readonly SectionMark[];
  /**
   * The double-quote glyph the typography profile uses (A8), so the
   * delimiter-pairing check counts the characters the house actually writes.
   * Absent means "count every double-quote glyph".
   */
  doubleQuoteStyle?: "curly" | "straight";
  /**
   * The text of each list item, in document order (A10).
   *
   * A list-consistency vote reads across the items of one list, and a text-only
   * scanner cannot see them. Absent means "no list items were acquired", and the
   * check stays silent rather than guessing.
   */
  listItems?: readonly string[];
}

interface MatchRange {
  start: number;
  end: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Build a matcher for one term, honouring both `wholeWord` and `caseSensitive`.
 *
 * The two settings select *different patterns*, not a pattern plus a filter. A
 * bounded pattern for a `wholeWord: false` rule would find nothing extra to
 * filter down from — `color` bounded does not match inside `colorful` at all —
 * so the boundary has to be omitted from the pattern itself.
 *
 * `\b` is deliberately not used. It is defined in terms of `\w`, which is
 * `[A-Za-z0-9_]`, so it treats `café` as ending at the `é` and `color` as
 * matching inside `coloré`. The lookaround form below uses Unicode letter and
 * number properties, so a house rule does not fire on a word in a language the
 * profile is not written for.
 */
function termPattern(value: string, wholeWord: boolean, caseSensitive: boolean): RegExp {
  const escaped = escapeRegExp(value);
  const body = wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
  return new RegExp(body, caseSensitive ? "gu" : "giu");
}

function findMatches(text: string, regex: RegExp): MatchRange[] {
  const results: MatchRange[] = [];
  [...text.matchAll(regex)].forEach((match) => {
    const start = match.index;
    const evidence = match[0];
    if (start === undefined || evidence === undefined) return;
    results.push({ start, end: start + evidence.length });
  });
  return results;
}

/**
 * Every whole-form occurrence of a literal whose ends are not letters or digits.
 *
 * Not `termPattern`, whose lookaround after the value needs a *word* character
 * to close a boundary. The dotted forms end in a period, so `e\.g\.` followed by
 * `\b` matches nothing — the boundary after a `.` wants a word character next.
 * This bounds the literal by non-letters instead, so `eg` is not found inside
 * `egg` while `e.g.` is found wherever it sits.
 */
function literalRanges(text: string, literal: string, excludeTrailingPeriod = false): MatchRange[] {
  const escaped = escapeRegExp(literal);
  const trailing = excludeTrailingPeriod ? "[\\p{L}\\p{N}_.]" : "[\\p{L}\\p{N}_]";
  return findMatches(text, new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?!${trailing})`, "gu"));
}

/**
 * The Latin abbreviations A3 governs, each as `[undotted, dotted]`.
 *
 * A closed set rather than "a short word ending in a full stop": `eg`, `ie` and
 * `etc` are the forms a house convention actually governs, and a general rule
 * would flag ordinary sentence-final periods and initials.
 */
const ABBREVIATION_PUNCTUATION_PAIRS: readonly (readonly [string, string])[] = [
  ["eg", "e.g."],
  ["ie", "i.e."],
  ["etc", "etc."],
];

function overlaps(left: MatchRange, right: Range): boolean {
  return left.start < right.end && right.start < left.end;
}

function makeRange(range: MatchRange): Range {
  return { start: range.start, end: range.end, unit: "character" };
}

/** A gap measured between two offsets. */
export interface MeasuredGap {
  /** The offset just after the preceding digit. */
  readonly start: number;
  /** The offset of the marker that follows the gap. */
  readonly end: number;
}

/**
 * Every place a digit run is followed by an optional gap and then a marker.
 *
 * Scanned by walking back from the marker rather than matched with a lookaround,
 * and that is deliberate. A pattern like `(?<=\d)(?<gap>[ \t]*)(?=[A-Za-z])` is
 * *zero-width* whenever the gap is empty — the whole match consumes nothing —
 * and a zero-width match is exactly the case where the captured group is least
 * dependable. All three spacing rules need the gap, so the marker is located by
 * a pattern that always consumes something and the gap is measured from it.
 */
function gapsBefore(
  text: string,
  marker: RegExp,
  /** What may legitimately precede the gap. */
  precededBy: RegExp = /\d/u,
): MeasuredGap[] {
  const gaps: MeasuredGap[] = [];
  [...text.matchAll(marker)].forEach((match) => {
    const markerStart = match.index;
    if (markerStart === undefined) return;
    let start = markerStart;
    while (start > 0 && /[ \t]/.test(text[start - 1] ?? "")) start -= 1;
    // A gap only counts as *spacing* when something meaningful precedes it.
    // Without this the space in "the NHS responded" would be reported as a
    // unit needing one. The predecessor is a parameter because a currency gap
    // follows a symbol, not a digit — a default of digit-only silently made
    // the currency rule unreachable.
    if (start === 0 || !precededBy.test(text[start - 1] ?? "")) return;
    gaps.push({ start, end: markerStart });
  });
  return gaps;
}

/**
 * Build a finding.
 *
 * `deterministic` carries the provenance spec §12 requires: which profile field
 * produced the finding, what was found, what was expected, and — critically —
 * whether a correction is actually available. A rule that finds a deviation it
 * cannot fix must say so, or the review UI offers an "Approve" for something
 * Apply will refuse.
 *
 * `safeBatchKey` is set only where every occurrence carrying the same key wants
 * the same correction. Spec §13 permits batch approval on that basis and no
 * other, so a key left off is a group that must be approved one at a time.
 *
 * `occurrenceGroupKey` is the batch key when there is one, and the profile path
 * and expected value otherwise. Grouping on the category alone would put
 * `01/02/2026` and an ambiguous currency figure in one bucket, and the group's
 * `expected` values would then differ — so the group would refuse batch approval
 * for the wrong reason, and the UI would show a mixed bucket under one heading.
 */
function makeFinding(params: {
  category: string;
  ruleId: string;
  profilePath: string;
  range: Range;
  message: string;
  severity: Severity;
  actual: string;
  expected: string;
  correctionAvailable: boolean;
  safeBatchKey?: string;
  /**
   * Why no correction is offered, when `correctionAvailable` is false (C3, G4).
   *
   * A reported-only finding that says nothing about *why* reads as a tool that
   * gave up. The reason names the true cause — the register shift, the absent
   * mapping, the field-order guess — rather than a host limitation, which is a
   * different fact about a different thing.
   */
  correctionReason?: string;
}): Finding {
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: params.category,
    range: params.range,
    message: params.message,
    severity: params.severity,
    evidence: params.actual,
    confidence: 1,
    ruleId: params.ruleId,
    nodeIds: [],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: params.actual,
    expected: params.expected,
    precondition: { kind: "text", expectedText: params.actual },
    deterministic: {
      profilePath: params.profilePath,
      actual: params.actual,
      expected: params.expected,
      occurrenceGroupKey: params.safeBatchKey ?? `${params.profilePath}|${params.expected}`,
      correctionAvailable: params.correctionAvailable,
      ...(params.correctionReason === undefined
        ? {}
        : { correctionReason: params.correctionReason }),
      ...(params.safeBatchKey === undefined ? {} : { safeBatchKey: params.safeBatchKey }),
    },
  };
}

function severityOf(rule: TerminologyRule): Severity {
  return rule.severity === "mandatory" ? "error" : "warning";
}

/**
 * Apply a replacement while preserving the source's own capitalisation.
 *
 * A case-insensitive rule matching `Programme` must not rewrite it to
 * `programme`: that is rewriting the opening word of a sentence, and the user
 * would be shown a lower-case start as a correction to their capitalisation.
 * The replacement's own capitalisation applies only when the source is fully
 * upper case, which is the acronym case.
 */
function matchCasing(source: string, replacement: string): string {
  if (source === source.toUpperCase() && /[A-Z]/.test(source)) return replacement.toUpperCase();
  const first = source[0];
  if (first !== undefined && first === first.toUpperCase()) {
    return (replacement[0]?.toUpperCase() ?? "") + replacement.slice(1);
  }
  return replacement;
}

/** The nearest heading at or before `offset`. */
function nearestHead(
  sectionHeads: readonly SectionMark[],
  offset: number,
): SectionMark | undefined {
  let best: SectionMark | undefined;
  sectionHeads.forEach((head) => {
    if (head.start <= offset && (best === undefined || head.start > best.start)) best = head;
  });
  return best;
}

/** The style of the paragraph containing `offset`. */
function styleAt(styleByStart: ReadonlyMap<number, string>, offset: number): string | undefined {
  let best: string | undefined;
  let bestStart = -1;
  styleByStart.forEach((style, start) => {
    if (start <= offset && start > bestStart) {
      bestStart = start;
      best = style;
    }
  });
  return best;
}

/**
 * Whether a scoped rule applies at this offset.
 *
 * Both scope keys are checked. Without the maps a scope cannot be evaluated, and
 * a rule that cannot be shown to apply must not fire: reporting a deviation
 * inside a quotation the author explicitly excluded is worse than missing one,
 * because the user cannot tell which of the two happened.
 */
function inScope(
  rule: TerminologyRule,
  offset: number,
  sectionHeads: readonly SectionMark[],
  styleByStart: ReadonlyMap<number, string> | undefined,
): boolean {
  const { withinSectionContaining, withinStyle } = rule.scope;
  if (withinStyle !== undefined) {
    if (styleByStart === undefined) return false;
    if (styleAt(styleByStart, offset) !== withinStyle) return false;
  }
  if (withinSectionContaining !== undefined) {
    const head = nearestHead(sectionHeads, offset);
    if (head === undefined || !head.text.includes(withinSectionContaining)) return false;
  }
  return true;
}

/**
 * Spec §4.2 terminology.
 *
 * Fires for each `terminology` rule and for the legacy `legacyPreferredTerminology`
 * record, because a profile authored under the old editor has entries in the
 * record and none in the list.
 *
 * Overlapping matches resolve longest-first, then earliest, then by rule id: two
 * rules for `organisation` and `organisation name` should report the longer one,
 * and reporting both is one deviation shown twice.
 */
export function findTerminologyIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules, styleByStart } = options;
  if (text.length === 0) return [];
  const sectionHeads = options.sectionHeads ?? [];

  /*
   * Required terms, checked first.
   *
   * A required term is a wording the house insists on, so its absence is the
   * deviation. Checked before the substitution pass because an absence overlaps
   * nothing: it is reported at offset 0 with a zero-length range, and a
   * substitution that claims that span would be reporting the wrong problem.
   *
   * Reported, never corrected. There is no text to rewrite - the term is not there -
   * and inventing a sentence to contain it would be the tool writing the author's
   * prose. The finding names the term and says where it would be expected.
   *
   * Matched with the same case sensitivity the rule declares, so a house that
   * insists on a lower-case term is not satisfied by a capitalised one and vice
   * versa. A term already present is silent, which is the compliant case.
   */
  const required: Finding[] = rules.requiredTerms
    .map((rule) => ({ rule, source: rule.source.trim() }))
    .filter((entry) => entry.source.length > 0)
    .filter(
      (entry) =>
        findMatches(text, termPattern(entry.source, entry.rule.wholeWord, entry.rule.caseSensitive))
          .length === 0,
    )
    .map((entry) =>
      makeFinding({
        category: "language.terminology.missing",
        ruleId: "language/terminology",
        profilePath: `language.requiredTerms.${entry.rule.id}`,
        // Zero-length at the document start: there is no span in the text to point
        // at, and a range that names one would send "Go to text" somewhere the
        // term is not.
        range: { start: 0, end: 0, unit: "character" },
        message: `This style requires the term “${entry.source}”`,
        severity: severityOf(entry.rule),
        actual: "",
        expected: entry.source,
        // No correction exists. Offering one would advertise an Apply that has
        // nothing to apply.
        correctionAvailable: false,
        correctionReason:
          "A required term that is absent has no text to rewrite; the author decides where it belongs.",
      }),
    );

  const legacy: TerminologyRule[] = Object.entries(rules.legacyPreferredTerminology)
    .filter(([source, replacement]) => source.trim().length > 0 && replacement.trim().length > 0)
    .map(([source, replacement]) => ({
      id: `legacy:${source.trim()}`,
      source: source.trim(),
      replacement: replacement.trim(),
      caseSensitive: false,
      wholeWord: true,
      severity: "advisory",
      scope: {},
    }));

  /*
   * The banned-term list, as terminology rules.
   *
   * `language.bannedTerms` is a plain list of words the house has forbidden, and
   * this function scanned `rules.terminology` and the legacy record but not it —
   * so the setting was declared in the registry as read by `language/banned` and
   * changed nothing, which is the spec §11 failure the audit exists to catch.
   * A banned term becomes a rule with *no* `replacement`, which is exactly how
   * the scanner below already says "remove this", so the two paths converge on
   * one implementation rather than two.
   *
   * Mandatory and case-insensitive because a banned word is forbidden however it
   * is capitalised, and whole-word because banning "utilise" is not a claim
   * about "utilisation".
   */
  const banned: TerminologyRule[] = rules.bannedTerms
    .map((term) => term.trim())
    .filter((term) => term.length > 0)
    .map((term) => ({
      id: `banned:${term}`,
      source: term,
      caseSensitive: false,
      wholeWord: true,
      severity: "mandatory" as const,
      scope: {},
    }));

  const findings: Finding[] = [];
  const claimed: Range[] = [];

  [...rules.terminology, ...legacy, ...banned]
    .flatMap((rule) =>
      findMatches(text, termPattern(rule.source, rule.wholeWord, rule.caseSensitive)).map(
        (range) => ({ rule, range }),
      ),
    )
    .sort((left, right) => {
      const leftLength = left.range.end - left.range.start;
      const rightLength = right.range.end - right.range.start;
      const byLength = rightLength - leftLength;
      if (byLength !== 0) return byLength;
      const byStart = left.range.start - right.range.start;
      if (byStart !== 0) return byStart;
      return left.rule.id.localeCompare(right.rule.id);
    })
    .forEach(({ rule, range }) => {
      if (claimed.some((taken) => overlaps(range, taken))) return;
      if (!inScope(rule, range.start, sectionHeads, styleByStart)) return;
      claimed.push(makeRange(range));

      const found = text.slice(range.start, range.end);
      const replacement = rule.replacement;
      // A rule with no replacement is a banned term. Omitting the field is how
      // a rule says "remove this", and it is deliberately not the same as
      // replacing with an empty string.
      const banned = replacement === undefined;
      const expected = banned ? "" : matchCasing(found, replacement);
      findings.push(
        /*
         * The category used to be `houseStyle.terminology` while the
         * `profilePath` right below it said `language.terminology.<id>` — the
         * category contradicted the field that produced it (ND-12). All three
         * siblings are under `language.terminology.` now (E4):
         * `preferred`, `missing` and `banned`.
         */
        makeFinding({
          category: banned ? "language.terminology.banned" : "language.terminology.preferred",
          ruleId: banned ? "language/banned" : "language/terminology",
          profilePath: banned ? "language.bannedTerms" : `language.terminology.${rule.id}`,
          range: makeRange(range),
          message: banned
            ? `Remove the banned term “${rule.source}”`
            : `Use “${expected}” instead of “${found}”`,
          severity: banned ? "error" : severityOf(rule),
          actual: found,
          expected,
          // Both are correctable — a banned term becomes a deleteRange, a
          // substitution a replaceText. Which one it is, is the planner's
          // call from the empty `expected`.
          correctionAvailable: true,
          /*
           * No batch key for a banned term, deliberately.
           *
           * Unlike a substitution, a deletion is not semantically neutral: it
           * removes the author's words rather than restating them, and the
           * planner already builds it as a non-reversible `deleteRange`. Spec §13
           * permits batch approval only where the correction is neutral, so the
           * key is withheld here exactly as `houseStyle.ts` withholds it for its
           * own banned-term rule. Without a key, `groupFindings` refuses the
           * batch and refuses it *with a reason the UI can show* — which is the
           * outcome the rule wants, rather than a disabled control with no
           * explanation.
           */
          ...(banned ? {} : { safeBatchKey: `terminology:${rule.source}:${expected}` }),
        }),
      );
    });

  // The required-term findings lead, because an absence is a whole-document
  // observation while a substitution is anchored at a span, and a reader working
  // top-down should see what is missing before what is misspelled.
  return [...required, ...findings].sort(
    (left, right) => left.range.start - right.range.start || left.range.end - right.range.end,
  );
}

/**
 * The paragraph style names that mark a paragraph as a heading.
 *
 * Matched on the name because that is all the reader gives us, and a localized
 * Word reports "Überschrift 1" where an English one says "Heading 1". The
 * consequence is that this rule is **silent on a non-English host**, which is the
 * safe direction: a heading-case check that cannot tell a heading from a body
 * paragraph must not guess. Stated here rather than discovered by a German user
 * reporting that ToneForge finds nothing.
 */
const HEADING_STYLE = /^(heading|title|subtitle)\b/iu;

/**
 * The words left lower case inside a title-case heading.
 *
 * The usual English rule, and a house can overrule it by listing a word in
 * `properNouns` — which is checked first, so a house that capitalises "The" in
 * "The Sun Report" wins over this list.
 */
const TITLE_CASE_MINOR_WORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "off",
  "on",
  "onto",
  "or",
  "over",
  "per",
  "so",
  "the",
  "to",
  "up",
  "via",
  "with",
  "yet",
]);

/**
 * Every paragraph the reader has told us is a heading, as a span.
 *
 * `styleByStart` is keyed by paragraph start, so the paragraphs are the gaps
 * between consecutive keys — the same reconstruction `styleAt` relies on when it
 * resolves an arbitrary offset. An absent or empty map names no paragraph, and
 * the honest answer to "which paragraphs are headings" on such a scan is none.
 */
function headingParagraphs(
  text: string,
  styleByStart: ReadonlyMap<number, string> | undefined,
): MatchRange[] {
  if (styleByStart === undefined || styleByStart.size === 0) return [];
  const starts = [...styleByStart.keys()].sort((left, right) => left - right);
  const heads: MatchRange[] = [];
  starts.forEach((start, index) => {
    const style = styleByStart.get(start);
    if (style === undefined || !HEADING_STYLE.test(style.trim())) return;
    const next = starts[index + 1];
    const end = next === undefined ? text.length : next;
    if (end > start) heads.push({ start, end });
  });
  return heads;
}

/**
 * Whether an offset falls inside any of the given spans.
 *
 * Gives a heading paragraph precedence over the prohibited-capital list (E3,
 * GA-7): a heading's words are capitalised by the heading convention, so a
 * mid-heading capital is that convention at work, not a common noun wrongly
 * capitalised.
 */
function withinRange(offset: number, ranges: readonly MatchRange[]): boolean {
  return ranges.some((range) => offset >= range.start && offset < range.end);
}

/**
 * `capitalisation.headingCase` — the convention this house writes headings in.
 *
 * This field was declared in the schema, named in `language/capitalisation`'s
 * `profilePaths`, and read by nothing. The registry therefore reported it as
 * wired, which is the same defect class as ND-13 under a third field name.
 *
 * **What each convention reports.**
 *
 * - `upper` — every lower-case letter in the heading. Correctable: upper-casing
 *   one letter inside a word cannot change which word it is.
 * - `title` — a word that should open with a capital and does not. Correctable
 *   for the same reason. The *reverse* — a capitalised word that should be a
 *   lower-case "of" — is deliberately **not** corrected: lower-casing a word the
 *   profile has not listed as a proper noun may destroy one.
 * - `sentence` — a word capitalised where only the first should be. Reported
 *   with no correction, for the same reason, and with all-upper-case words
 *   skipped: an acronym in a heading is not a capitalisation error, and flagging
 *   one would make the rule cry wolf on every document that names a product.
 */
function checkHeadingCase(
  text: string,
  rules: CapitalisationProfile,
  headingRanges: readonly MatchRange[],
): Finding[] {
  // `undefined` means the house has not chosen a heading convention, which is a
  // different answer from "sentence case" — and is the reason the field is
  // optional rather than defaulting.
  const wanted = rules.headingCase;
  if (wanted === undefined) return [];

  const findings: Finding[] = [];
  const properNouns = new Set(rules.properNouns.map((noun) => noun.trim().toLowerCase()));

  const headingFinding = (
    offset: number,
    character: string,
    expected: string,
    correctionAvailable: boolean,
    message: string,
  ): void => {
    findings.push(
      makeFinding({
        category: "language.capitalisation.headingCase",
        ruleId: "language/capitalisation",
        profilePath: "language.capitalisation.headingCase",
        range: { start: offset, end: offset + character.length, unit: "character" },
        message,
        severity: "warning",
        actual: character,
        expected,
        correctionAvailable,
        ...(correctionAvailable
          ? {}
          : {
              correctionReason:
                "Lower-casing a capitalised word risks deleting a proper noun the profile does not list.",
            }),
        // No batch key: each finding wants a different correction, and a key is a
        // claim that every occurrence under it wants the same edit.
      }),
    );
  };

  headingRanges.forEach((paragraph) => {
    const raw = text.slice(paragraph.start, paragraph.end);
    const body = raw.trim();
    if (body.length === 0) return;
    const bodyStart = paragraph.start + (raw.length - raw.trimStart().length);

    if (wanted === "upper") {
      // Walked with a running code-unit cursor rather than `indexOf`, because a
      // heading may contain the same letter twice and `indexOf` would report both
      // occurrences at the first one's offset.
      let cursor = bodyStart;
      for (const character of body) {
        if (character === character.toLowerCase() && character !== character.toUpperCase()) {
          headingFinding(
            cursor,
            character,
            character.toUpperCase(),
            true,
            "A heading is written in upper case in this house",
          );
        }
        cursor += character.length;
      }
      return;
    }

    let colonAt = body.indexOf(":");
    for (const match of body.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)) {
      const word = match[0];
      const at = match.index ?? 0;
      const lower = word.toLowerCase();
      const first = word[0];
      if (first === undefined) continue;
      // A word is capitalised after a colon in every title-case style in use, and
      // a subtitle introduced by one is not an error.
      const afterColon = colonAt !== -1 && colonAt < at;
      if (afterColon) colonAt = -1;
      const isFirstWord = at === 0;
      const isAcronym = word === word.toUpperCase();
      const isLower = first === first.toLowerCase() && first !== first.toUpperCase();

      if (wanted === "title" && isLower) {
        if (isFirstWord || afterColon || properNouns.has(lower)) continue;
        if (TITLE_CASE_MINOR_WORDS.has(lower)) continue;
        headingFinding(
          bodyStart + at,
          first,
          first.toUpperCase(),
          true,
          "A heading is written in title case in this house",
        );
        continue;
      }

      if (wanted === "sentence" && !isLower && !isAcronym) {
        if (isFirstWord || afterColon || properNouns.has(lower)) continue;
        headingFinding(
          bodyStart + at,
          first,
          "",
          false,
          "A heading is written in sentence case, so only its first word is capitalised",
        );
      }
    }
  });

  return findings;
}

/**
 * Spec §4.2 capitalisation.
 *
 * Three checks with three different failure modes, reported separately rather
 * than merged: a heading in the wrong case, a proper noun in lower case, and a
 * common noun in upper case. One merged "capitalisation" finding would give the
 * user a single type with three meanings, and the correction for one is
 * frequently wrong for another.
 *
 * The sentence-initial check that used to live here is **deleted** (R1/E9):
 * sentence-initial capitalisation is a core Word grammar rule applied everywhere,
 * and this copy false-positived on `e.g.`, `i.e.`, `Fig.` and initials. It was a
 * worse copy of a rule Word runs reliably.
 */
export function findCapitalisationIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules, styleByStart } = options;
  if (text.length === 0) return [];
  const capitalisation = rules.capitalisation;
  // Computed once: the heading spans are needed both to check heading case and
  // to give a heading precedence over the prohibited-capital list (E3, GA-7).
  const headingRanges = headingParagraphs(text, styleByStart);
  // First, because a heading that is not in the house's case is the deviation a
  // reader notices before anything else on the page.
  const findings: Finding[] = checkHeadingCase(text, capitalisation, headingRanges);

  capitalisation.properNouns.forEach((noun) => {
    const term = noun.trim();
    if (term.length === 0) return;
    // Matched case-insensitively then checked, because the whole point is to
    // catch `parliament` where the profile wants `Parliament` — a
    // case-sensitive match would never see it.
    findMatches(text, termPattern(term, true, false)).forEach((range) => {
      const found = text.slice(range.start, range.end);
      const first = found[0];
      if (first === undefined || first === first.toUpperCase()) return;
      findings.push(
        makeFinding({
          category: "language.capitalisation.properNoun",
          ruleId: "language/capitalisation",
          profilePath: "language.capitalisation.properNouns",
          range: makeRange(range),
          message: `“${term}” is a proper noun and takes a capital letter`,
          severity: "warning",
          actual: found,
          expected: matchCasing(found, term),
          correctionAvailable: true,
          safeBatchKey: `properNoun:${term}`,
        }),
      );
    });
  });

  capitalisation.prohibitedCapitalised.forEach((word) => {
    const term = word.trim();
    if (term.length === 0) return;
    // The pattern requires the capital, so only the capitalised form matches.
    const capitalised = (term[0]?.toUpperCase() ?? "") + term.slice(1);
    findMatches(text, termPattern(capitalised, true, true)).forEach((range) => {
      /*
       * The heading convention wins inside a heading (E3, GA-7).
       *
       * A title-case heading capitalises `Committee` because it is a capitalised
       * word in a title, and `headingCase` (above) is the check that judges that.
       * Reporting the same capital against `prohibitedCapitalised` would pit two
       * of the house's own lists against each other on one character, which is
       * exactly the contradiction the audit forbids. So a prohibited word inside a
       * heading is skipped here, as a sentence-opening capital already is.
       */
      if (withinRange(range.start, headingRanges)) return;
      /*
       * A capital that opens a sentence is the rule, not a violation of it.
       *
       * The list names words that are not proper nouns and so are written in
       * lower case *within* a sentence. The first word of a sentence is
       * capitalised whatever it is, so reporting "The Committee met." would
       * tell the author to delete the capital that English requires — and the
       * user who approved it would be shown a lower-case sentence start as a
       * correction.
       *
       * Skipped at the very start of the text and after sentence-ending
       * punctuation, with opening quotes allowed between them: `He said "The
       * Committee met."` opens a quoted sentence, not a mid-sentence use.
       */
      const before = text.slice(0, range.start);
      const preceding = before.replace(/[\s"'(\[]*$/u, "");
      const last = preceding.at(-1);
      if (last === undefined || /[.!?]/u.test(last)) return;
      const found = text.slice(range.start, range.end);
      findings.push(
        makeFinding({
          category: "language.capitalisation.prohibited",
          ruleId: "language/capitalisation",
          profilePath: "language.capitalisation.prohibitedCapitalised",
          range: makeRange(range),
          message: `“${term}” is not a proper noun and is written in lower case`,
          severity: "warning",
          actual: found,
          expected: term,
          correctionAvailable: true,
          safeBatchKey: `prohibitedCapital:${term}`,
        }),
      );
    });
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * Spec §4.2 abbreviations.
 *
 * Checked in the order a copy-editor would make them: a prohibited form is a
 * hard error, a first-use expansion requirement is a structural observation
 * about the document rather than a deviation at a span, and a long form written
 * where the house prefers the short one is an ordinary span-local substitution.
 */
export function findAbbreviationIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const abbreviations = rules.abbreviations;

  /*
   * Spans the prohibited check has already claimed.
   *
   * A profile can put the same form in `prohibitedVariants` and name a
   * `preferredExpanded` replacement for it. Both checks would then want to write
   * over one range, which is ND-2 — two owners for one character, and the
   * planner is entitled to refuse the whole plan over it. The prohibited rule
   * wins the claim: it is the stricter of the two, it is the one that says the
   * form may not appear at all, and it carries the `approved` replacement that
   * the user is more likely to accept.
   */
  const prohibitedSpans: MatchRange[] = [];

  abbreviations.prohibitedVariants.forEach((variant) => {
    const term = variant.trim();
    if (term.length === 0) return;
    findMatches(text, termPattern(term, true, false)).forEach((range) => {
      const found = text.slice(range.start, range.end);
      const approved = abbreviations.approved[found] ?? abbreviations.approved[term];
      prohibitedSpans.push(range);
      findings.push(
        makeFinding({
          category: "language.abbreviation.prohibited",
          ruleId: "language/abbreviations",
          profilePath: "language.abbreviations.prohibitedVariants",
          range: makeRange(range),
          message: `“${term}” is not an approved abbreviation`,
          severity: "error",
          actual: found,
          expected: approved ?? "",
          // Correctable only when the profile supplies the approved form.
          // Otherwise the planner has nothing to substitute, and offering
          // Approve would be an offer the Apply path cannot honour.
          correctionAvailable: approved !== undefined,
          ...(approved === undefined
            ? {
                correctionReason:
                  "The profile supplies no approved form for this abbreviation, so there is nothing to substitute.",
              }
            : {}),
          safeBatchKey: `abbrevProhibited:${term}`,
        }),
      );
    });
  });

  // Only enforced when the profile asked. `undefined` means "not configured",
  // which is a different answer from a decision that it is not required.
  if (abbreviations.requireFirstUseExpansion === true) {
    Object.keys(abbreviations.approved).forEach((short) => {
      const expansion = abbreviations.approved[short];
      if (expansion === undefined) return;
      const matches = findMatches(text, termPattern(short, true, false));
      const first = matches[0];
      // No occurrence is not a deviation, and one already preceded by its
      // expansion is compliant.
      if (first === undefined) return;
      if (text.slice(0, first.start).toLowerCase().includes(expansion.toLowerCase())) return;
      findings.push(
        makeFinding({
          category: "language.abbreviation.firstUse",
          ruleId: "language/abbreviations",
          profilePath: "language.abbreviations.requireFirstUseExpansion",
          range: makeRange(first),
          message: `Expand “${short}” to “${expansion}” on first use`,
          severity: "warning",
          actual: text.slice(first.start, first.end),
          expected: `${expansion} (${short})`,
          correctionAvailable: true,
          safeBatchKey: `abbrevFirstUse:${short}`,
        }),
      );
    });
  }

  /*
   * A house can hold both of these at once.
   *
   * `approved` says which short form is permitted; `preferredExpanded` says which
   * rendering the running text should actually use. Reporting the long form
   * everywhere would then contradict the first-use rule immediately above, which
   * *requires* the long form to appear before the first short one. Two rules
   * disagreeing about the same sentence is exactly what this whole audit is about,
   * so they are read together rather than independently.
   *
   * **Where the long form stops being licensed.** When the profile asks for the
   * expansion on first use, a long form that precedes the first short form is the
   * expansion the profile demanded, and reporting it would ask the user to delete
   * the very thing the other rule just told them to add. Everything after that
   * point is an ordinary deviation. When the profile does *not* ask for the
   * expansion there is no licensed long form at all, and every occurrence counts.
   *
   * **A boundary, stated rather than hidden.** The rule is conservative in the gap
   * the schema cannot express: two long forms before the first short one are both
   * excused, though the profile licenses only one. Excusing them is the safe error
   * — it under-reports, and under-reporting never rewrites prose the author wrote.
   */
  const requiresExpansion = abbreviations.requireFirstUseExpansion === true;

  Object.entries(abbreviations.preferredExpanded).forEach(([longForm, shortForm]) => {
    const source = longForm.trim();
    const replacement = shortForm.trim();
    if (source.length === 0 || replacement.length === 0) return;
    // A profile that maps a form to itself has expressed no preference, and
    // reporting it would offer a no-op correction the user could only decline.
    if (source.toLowerCase() === replacement.toLowerCase()) return;

    const licensedUpTo = requiresExpansion
      ? (findMatches(text, termPattern(replacement, true, false))[0]?.end ?? -1)
      : -1;

    findMatches(text, termPattern(source, true, false)).forEach((range) => {
      if (range.start < licensedUpTo) return;
      const alreadyClaimed = prohibitedSpans.some(
        (claimed) => range.start < claimed.end && claimed.start < range.end,
      );
      if (alreadyClaimed) return;
      findings.push(
        makeFinding({
          category: "language.abbreviation.preferredExpanded",
          ruleId: "language/abbreviations",
          profilePath: `language.abbreviations.preferredExpanded.${source}`,
          range: makeRange(range),
          message: `“${source}” is written long where this house prefers “${replacement}”`,
          severity: "warning",
          actual: text.slice(range.start, range.end),
          expected: replacement,
          correctionAvailable: true,
          safeBatchKey: `abbrevPreferred:${source}`,
        }),
      );
    });
  });

  /*
   * A3 — abbreviation punctuation.
   *
   * The dotted and undotted renderings are the same abbreviation, so this is an
   * ordinary span-local substitution in whichever direction the house chose.
   * Only the closed Latin set above is checked.
   *
   * `ponytail:` the undotted correction deletes the trailing period, so a
   * sentence-final `etc.` becomes `etc` without its terminator. Whether that
   * period is also the sentence's is a grammar judgement this deterministic rule
   * does not make; the user approves each occurrence.
   */
  if (abbreviations.punctuation !== undefined) {
    const wantsDotted = abbreviations.punctuation === "dotted";
    ABBREVIATION_PUNCTUATION_PAIRS.forEach(([undotted, dotted]) => {
      const source = wantsDotted ? undotted : dotted;
      const target = wantsDotted ? dotted : undotted;
      /*
       * When the source is the *undotted* form, a following period must exclude a
       * match: `etc` inside `etc.` is the dotted form written out, not an
       * undotted abbreviation that needs a full stop adding. The dotted source
       * needs no such guard — its own period is part of the match.
       */
      literalRanges(text, source, wantsDotted).forEach((range) => {
        const alreadyClaimed = prohibitedSpans.some(
          (claimed) => range.start < claimed.end && claimed.start < range.end,
        );
        if (alreadyClaimed) return;
        findings.push(
          makeFinding({
            category: "language.abbreviation.punctuation",
            ruleId: "language/abbreviations",
            profilePath: "language.abbreviations.punctuation",
            range: makeRange(range),
            message: `“${source}” is written ${
              wantsDotted ? "without its full stops" : "with full stops"
            } where this house prefers “${target}”`,
            severity: "warning",
            actual: text.slice(range.start, range.end),
            expected: target,
            correctionAvailable: true,
            safeBatchKey: `abbrevPunctuation:${source}`,
          }),
        );
      });
    });
  }

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * Spec §4.2 numbers.
 *
 * Separator and spacing are span-local substitutions. The number-word threshold
 * and the "write ranges as words" style are *reporting* observations: spelling
 * out "ten" changes the author's prose, and rewriting a range as "to" changes
 * its register. Both are reported non-correctable so the review never offers an
 * Approve for a change to how the author writes.
 */
export function findNumberIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const numbers = rules.numbers;

  /*
   * **The decimal separator check moved out of this rule (D2, ND-2).**
   *
   * It used to run here as well as in `checkDecimalSeparator`, and both reported
   * the same character: the typography scanner under `typography.decimalSeparator`
   * and this one under `language.number.decimalSeparator`. Two changes over one
   * range is a plan the conflict detector is entitled to refuse, so a single
   * separator deviation could block every unrelated correction in the document.
   *
   * The two settings were never genuinely duplicates — `1.00` is a decimal,
   * `1,000` is a group — but only one rule may report either. `typography` owns
   * both separators, it applies the same structural group-mark guard, and this
   * function now owns only what the number *convention* adds: percentage
   * spacing, the number-word threshold, the range style and the negative-number
   * form.
   */

  /*
   * Percentage spacing.
   *
   * The gap between the number and the sign is captured, then compared with
   * what the profile wants. The comparison has to be *is this the wanted form*,
   * not *does this look wrong*: an earlier version skipped a match whose gap
   * already matched the profile, which discarded exactly the cases it existed
   * to report and left the rule silent.
   *
   * The marker is the percent sign alone. Matching the spelled-out forms as well
   * meant `gapsBefore` measured the gap in front of the *word*, so under the
   * default tight rule "50 percent" reported a deviation and proposed deleting
   * the space — turning a correctly written figure into "50percent". A
   * punctuation-spacing setting has no opinion about how the word is spelled,
   * and `gapsBefore` already refuses a gap with no digit before it.
   */
  const wantsSpace = numbers.percentageSpacing === "space";
  gapsBefore(text, /%/gu).forEach(({ start, end }) => {
    const gap = text.slice(start, end);
    if (gap.length > 0 === wantsSpace) return;
    findings.push(
      makeFinding({
        category: "language.number.percentageSpacing",
        ruleId: "language/numbers",
        profilePath: "language.numbers.percentageSpacing",
        range: { start, end, unit: "character" },
        message: wantsSpace
          ? "A percentage takes a space before the sign"
          : "A percentage takes no space before the sign",
        severity: "warning",
        actual: gap,
        expected: wantsSpace ? " " : "",
        correctionAvailable: true,
        safeBatchKey: `percentSpacing:${numbers.percentageSpacing}`,
      }),
    );
  });

  /*
   * Reported, never corrected. See the function's own note.
   *
   * The numeral must be a whole number standing alone. The old lookarounds only
   * excluded *letters*, so `2026` matched as `202` and `3.50` matched as both
   * `3` and `50`: the rule reported "spell out 202" against a year, and offered
   * the same remedy for the integer and the fractional part of one figure. A
   * digit or a numeric separator on either side means the numeral is part of a
   * longer number, and this rule has no correction for that anyway — rewriting
   * `3.50` as "three point five zero" is a change of register, not a spelling.
   */
  const threshold = numbers.numberWordThreshold;
  if (threshold !== null) {
    [...text.matchAll(/(?<![\p{L}\d.,])\d{1,3}(?![\p{L}\d.,])/gu)].forEach((match) => {
      const value = Number(match[0]);
      if (!Number.isFinite(value) || value > threshold) return;
      const start = match.index;
      if (start === undefined) return;
      findings.push(
        makeFinding({
          category: "language.number.spelling",
          ruleId: "language/numbers",
          profilePath: "language.numbers.numberWordThreshold",
          range: { start, end: start + match[0].length, unit: "character" },
          message: `Numbers at or below ${threshold} are spelled out in this style`,
          severity: "warning",
          actual: match[0],
          expected: "",
          // Spelling out a numeral rewrites the author's prose. Reporting it
          // without a correction is the honest answer: the user decides.
          correctionAvailable: false,
          correctionReason:
            "Spelling a numeral out rewrites the author's prose, which the tool must not do for them.",
        }),
      );
    });
  }
  /*
   * Range style.
   *
   * All three styles are enforced, `enDash` included. An earlier version only
   * checked the two non-default styles, which left the *default* profile with
   * no range check at all — a rule that only fires for people who changed the
   * setting.
   */
  const wantsTo = numbers.rangeStyle === "to";
  const dash = numbers.rangeStyle === "hyphen" ? "-" : "–";
  /*
   * One pattern for all three styles, matching *any* range form and then
   * comparing, rather than the dash branch matching only dashes. A profile that
   * wants an en dash must still be told about `10 to 20`, and a pattern that
   * only looked for a dash could never report it.
   *
   * The pattern is a literal rather than a class built by interpolation. The
   * class version had to exclude the wanted dash to be worth matching at all,
   * and interpolating it produced `[\d\s-–—]` — an unescaped hyphen mid-class,
   * which is a range from `s` to `–` and throws at construction. A throw in the
   * rule's setup takes down every number check, not just the range one, which
   * is how an unrelated separator test ended up reporting this.
   */
  const rangePattern = /(?<=\d)\s*(?:[-–—]|to)\s*(?=\d)/gu;
  /* A date's separators are not ranges; `findDateIssues` reports the date once. */
  const dates = [...text.matchAll(/\b\d{4}([-–—])\d{1,2}\1\d{1,2}\b/gu)];
  const insideDate = (at: number): boolean =>
    dates.some((date) => at >= date.index && at < date.index + date[0].length);
  /*
   * Whether this match is one separator in a longer chain of digits.
   *
   * A chain is detected by looking outward: a separator is part of one when
   * either side's digit run is itself continued by another separator. A
   * standalone `10-20` has nothing beyond either run and stays correctable.
   */
  const partOfChain = (start: number, end: number): boolean => {
    let left = start;
    while (left > 0 && /\d/u.test(text[left - 1] ?? "")) left -= 1;
    let right = end;
    while (right < text.length && /\d/u.test(text[right] ?? "")) right += 1;
    const before = left > 0 ? text[left - 1] : undefined;
    const after = right < text.length ? text[right] : undefined;
    return (
      (before !== undefined && /[-–—]/u.test(before) && /\d/u.test(text[left - 2] ?? "")) ||
      (after !== undefined && /[-–—]/u.test(after) && /\d/u.test(text[right + 1] ?? ""))
    );
  };
  const ranges = numbers.rangeStyle === "asWritten" ? [] : [...text.matchAll(rangePattern)];
  ranges.forEach((match) => {
    const start = match.index;
    if (start === undefined) return;
    const found = match[0];
    if (insideDate(start) || isIdentifierRangeContext(text, start, start + found.length)) return;
    const foundTo = /(^|\s)to(\s|$)/u.test(found);
    const foundDash = found.includes("-") ? "-" : found.includes("–") ? "–" : "—";
    /*
     * Skip only when the form found is the form wanted, and compare the axis
     * the profile actually constrains.
     *
     * The previous test was `foundTo === wantsTo`, which returns early for
     * *every* dash under a dash profile — `10-20` with an en-dash profile is
     * `false === false`, so the finding was dropped before it was built and
     * dash corrections were unreachable in practice. Under a dash profile the
     * question is which dash, not whether the word `to` appeared; only a `to`
     * profile constrains the axis `foundTo` measures.
     */
    if (wantsTo) {
      if (foundTo) return;
    } else if (!foundTo && foundDash === dash) {
      return;
    }
    const chained = partOfChain(start, start + found.length);
    findings.push(
      makeFinding({
        category: "language.number.range",
        ruleId: "language/numbers",
        profilePath: "language.numbers.rangeStyle",
        range: { start, end: start + found.length, unit: "character" },
        message: wantsTo ? "A range is written with “to”" : `A range is written with “${dash}”`,
        severity: "warning",
        actual: found,
        expected: wantsTo ? " to " : dash,
        /*
         * Rewriting a range's punctuation is safe. Rewriting it as words is not,
         * and neither is rewriting one separator inside a chain: the dash may be
         * a date's or an identifier's, and only the author knows which. Those
         * are reported so the deviation is visible, with no correction and no
         * batch key, because a batch key is a claim that every occurrence wants
         * the same edit.
         */
        correctionAvailable: !wantsTo && !chained,
        ...(wantsTo || chained
          ? {
              correctionReason: wantsTo
                ? "Rewriting a range as words changes the author's register."
                : "Rewriting one separator inside a chained figure would guess which chain element it is.",
            }
          : { safeBatchKey: `range:${numbers.rangeStyle}` }),
      }),
    );
  });

  /*
   * How a negative number is written.
   *
   * Both directions are correctable, unlike the range rule's "to" form: `(5)` and
   * `-5` are the same number written two ways, and neither correction changes the
   * author's prose or the value.
   *
   * **What counts as a parenthesised negative.** A figure of two or more digits, or
   * one carrying a decimal separator. A *single* digit in parentheses is left
   * alone, because `(1)` and `(5)` are indistinguishable and `(1)` is far more
   * often a numbered reference. That means a genuine `(5)` is not reported — an
   * under-report rather than a wrong correction, which is the direction this audit
   * has taken everywhere else. Two digits and up is the threshold, and it is one
   * boundary rather than two contradictory ones.
   *
   * **What counts as a minus.** The sign must not be preceded by a letter, digit,
   * slash or hyphen, so the hyphens in `2026-05-31`, in `AB-12` and in a
   * telephone number are not read as negatives — they continue a word or a run,
   * they do not start one.
   */
  if (numbers.negativeNumber === "parenthesis") {
    [...text.matchAll(/(?<![\p{L}\d/-])[-−](\d[\d.,]*)(?![\d/-])/gu)].forEach((match) => {
      const start = match.index;
      if (start === undefined) return;
      findings.push(
        makeFinding({
          category: "language.number.negative",
          ruleId: "language/numbers",
          profilePath: "language.numbers.negativeNumber",
          range: { start, end: start + match[0].length, unit: "character" },
          message: "This style writes a negative number in parentheses",
          severity: "warning",
          actual: match[0],
          expected: `(${match[1]})`,
          correctionAvailable: true,
          safeBatchKey: "negativeParenthesis",
        }),
      );
    });
  } else if (numbers.negativeNumber === "minus") {
    // `(1.5)` is a figure whatever its size; `(1)` and `(5)` may be references.
    [...text.matchAll(/\((\d{2,}(?:[.,]\d+)?|\d+[.,]\d+)\)/gu)].forEach((match) => {
      const start = match.index;
      if (start === undefined) return;
      findings.push(
        makeFinding({
          category: "language.number.negative",
          ruleId: "language/numbers",
          profilePath: "language.numbers.negativeNumber",
          range: { start, end: start + match[0].length, unit: "character" },
          message: "This style writes a negative number with a minus sign",
          severity: "warning",
          actual: match[0],
          expected: `-${match[1]}`,
          correctionAvailable: true,
          safeBatchKey: "negativeMinus",
        }),
      );
    });
  }

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * Name the shape a written date has.
 *
 * **`dmy` and `mdy` are separated here, and this is what makes the locale
 * enforceable.** Both describe `05/03/2026`, and the tool cannot tell which day
 * the author meant — but it *can* tell which order the house wrote the fields in
 * when the first field exceeds 12. `25/12/2026` has no valid month-first reading, so
 * it is day-first by construction; `05/03/2026` could be either, and stays
 * `numeric`.
 *
 * So the locale's default is not applied by guessing at the ambiguous case. It
 * silences the *unambiguous* wrong-order case, and leaves the ambiguous one to the
 * existing `requireUnambiguous` refusal. A locale that tried to resolve `05/03/2026`
 * by convention would be the tool deciding what day a date names — precisely what
 * the rule's own comment says it must not do.
 */
function describeDateShape(found: string): string {
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/u.test(found)) return "year-first";
  if (/^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/u.test(found)) return "day-month-year";
  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/u.exec(found);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    // A first field above 12 cannot be a month, so the order is day-first.
    if (first > 12) return "dmy";
    // A second field above 12 cannot be a day, so the order is month-first.
    if (second > 12) return "mdy";
    // Both fields are valid as either. Reporting a shape here would be a guess.
    return "numeric";
  }
  return "unrecognised";
}

/**
 * Name a shape for a message.
 *
 * `DATE_SHAPE_LABELS` is the same table the date editor offers, so the sentence a
 * finding is reported with and the choice a user makes in the editor come from one
 * list. An id outside it — `unrecognised`, or a profile written before this table
 * existed — is echoed rather than dropped, because silently naming it "numerically"
 * would misdescribe what the rule actually found.
 */
function describeShape(id: string): string {
  return DATE_SHAPE_LABELS[id as DateShapeId] ?? id;
}

/** The fields a recognised date names, and the separator it wrote between them. */
interface DateParts {
  day: number;
  month: number;
  year: string;
  separator: string;
}

/**
 * Read the day, month and year out of a date whose field order is known.
 *
 * The `shape` was already decided by `describeDateShape`, so this does not
 * re-derive it: `dmy` and `mdy` differ only in which captured field is the day,
 * and `numeric` — both fields valid as either — has no order to read and returns
 * null.
 */
function parseDateParts(found: string, shape: string): DateParts | null {
  if (shape === "year-first") {
    const match = /^(\d{4})([-/.])(\d{1,2})[-/.](\d{1,2})$/u.exec(found);
    if (match === null) return null;
    return {
      year: match[1] ?? "",
      month: Number(match[3]),
      day: Number(match[4]),
      separator: match[2] ?? "-",
    };
  }
  if (shape === "dmy" || shape === "mdy") {
    const match = /^(\d{1,2})([-/.])(\d{1,2})[-/.](\d{2,4})$/u.exec(found);
    if (match === null) return null;
    const first = Number(match[1]);
    const second = Number(match[3]);
    return {
      day: shape === "dmy" ? first : second,
      month: shape === "dmy" ? second : first,
      year: match[4] ?? "",
      separator: match[2] ?? "/",
    };
  }
  if (shape === "day-month-year") {
    const match = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/u.exec(found);
    if (match === null) return null;
    const month = monthNumber(match[2] ?? "");
    if (month === null) return null;
    // A spelled date carries no separator of its own; a numeric target falls
    // back to the commonest one rather than inventing a hyphen the source never
    // used.
    return { day: Number(match[1]), month, year: match[3] ?? "", separator: "/" };
  }
  return null;
}

/**
 * Rewrite a field-ordered date into the shape the house prefers (C6, G6).
 *
 * Returns null where the field order is not known — the `numeric` shape, which
 * is the one case where reordering the fields would be the tool deciding which
 * day the date names. That null is what keeps a `language.date.format` finding
 * report-only exactly when it should be, without the caller re-deciding.
 *
 * The source's separator and year width are preserved: a house that wrote
 * `25/12/26` is answered with a rearrangement, not with a four-digit year or a
 * new separator it never used. `day-month-year` is the one shape that spells the
 * month, because naming it is what that shape means.
 */
function formatDateShape(found: string, shape: string, targetId: string): string | null {
  const parts = parseDateParts(found, shape);
  if (parts === null) return null;
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  switch (targetId) {
    case "year-first":
      return `${parts.year}${parts.separator}${mm}${parts.separator}${dd}`;
    case "dmy":
      return `${dd}${parts.separator}${mm}${parts.separator}${parts.year}`;
    case "mdy":
      return `${mm}${parts.separator}${dd}${parts.separator}${parts.year}`;
    case "day-month-year": {
      const name = MONTH_NAMES[parts.month - 1];
      return name === undefined ? null : `${parts.day} ${name} ${parts.year}`;
    }
    default:
      return null;
  }
}

/**
 * Spec §4.2 dates.
 *
 * Reports the *shape* it recognised against the shape the profile prefers. It
 * never resolves which day a period refers to and never compares two dates —
 * that is Semantic Review's job, and a deterministic answer would be a guess.
 */
export function findDateIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const dates = rules.dates;
  const declared = dates.formats.find((format) => format.preferred);

  /*
   * The locale's default shape, and only as a fallback (D5).
   *
   * An explicit `preferred` format always wins — a house that writes `31/05/2026`
   * under an `en-GB` default has made its own choice, and overruling it with the
   * locale beside it would be the tool deciding the house's conventions for it.
   *
   * With no declared preference the locale supplies one. That is the change that
   * makes `locale` enforced rather than decorative: before this, selecting a
   * locale changed nothing at all, because `requireUnambiguous` alone cannot tell
   * a month-first date from a day-first one — only the *preferred shape* can.
   *
   * The reported `profilePath` is the one that actually produced the
   * comparison, so a finding says which setting the user should change to
   * silence it.
   */
  const fallback = LOCALE_DATE_SHAPES[rules.locale];
  const preferred = declared ?? { id: fallback.id, format: fallback.format, preferred: true };
  const preferredPath = declared ? "language.dates.formats" : "language.locale";

  const dateLike =
    /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\b/gu;

  [...text.matchAll(dateLike)].forEach((match) => {
    const { index: start, 0: found } = match;
    if (start === undefined || !mayBeDate(text, start, start + found.length)) return;
    const shape = describeDateShape(found);
    if (shape === preferred.id) return;

    if (shape === "numeric" && dates.requireUnambiguous) {
      findings.push(
        makeFinding({
          category: "language.date.ambiguous",
          ruleId: "language/dateAmbiguous",
          profilePath: "language.dates.requireUnambiguous",
          range: { start, end: start + found.length, unit: "character" },
          message: "This date is ambiguous: it could be read as day-first or month-first",
          severity: "error",
          actual: found,
          expected: "",
          // Reordering the fields would change which day the date names if the
          // reader guessed the other way. The user resolves it; the tool
          // points at it.
          correctionAvailable: false,
          correctionReason:
            "Which field is the day cannot be known without the reader resolving it.",
        }),
      );
      return;
    }

    /*
     * A field-ordered date can be rewritten: `dmy`, `mdy`, `year-first` and
     * `day-month-year` each fix which field is the day, so rearranging them
     * restates the same date (C6, G6). The formatter returns the replacement it
     * computed, or null where the order is unknown — the `numeric` shape, which
     * is the one case where a rewrite would be a guess.
     */
    const reformatted = formatDateShape(found, shape, preferred.id);
    findings.push(
      makeFinding({
        category: "language.date.format",
        ruleId: "language/dates",
        profilePath: preferredPath,
        range: { start, end: start + found.length, unit: "character" },
        message: `Dates in this style are written ${describeShape(preferred.id)}`,
        severity: "warning",
        actual: found,
        expected: reformatted ?? "",
        ...(reformatted === null
          ? {
              correctionAvailable: false,
              correctionReason:
                "Converting between date shapes means deciding which field is the day.",
            }
          : { correctionAvailable: true }),
      }),
    );
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * Spec §4.2 currency.
 *
 * The magnitude field is deliberately *not* enforced: rewriting `4,200,000` as
 * `4.2m` changes a figure's precision, and a figure is the one thing in a
 * document a formatting tool must not round. The setting is read by the UI to
 * explain the profile, and the registry declares it so the orphan-setting audit
 * knows it is a deliberate exclusion rather than an oversight.
 */
export function findCurrencyIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const currency = rules.currency;

  if (currency.representation === "symbol") {
    // Built from `CURRENCY_CODES`, the same constant the magnitude marker reads
    // (E5, GA-8), so the two code lists cannot diverge.
    const writtenAsCode = new RegExp(
      `(?<![\\p{L}\\d.,${CURRENCY_SYMBOL_CHARS}])\\d+(?:[.,]\\d+|[ \\u00a0]\\d{3})*\\s?(?:${CODES_WITH_SYMBOL})\\b(?!\\s*\\d)`,
      "gu",
    );
    [...text.matchAll(writtenAsCode)].forEach((match) => {
      const start = match.index;
      if (start === undefined) return;
      findings.push(
        makeFinding({
          category: "language.currency.representation",
          ruleId: "language/currency",
          profilePath: "language.currency.representation",
          range: { start, end: start + match[0].length, unit: "character" },
          message: "This style writes currency as a symbol, not a code",
          severity: "warning",
          actual: match[0],
          expected: "",
          // Which symbol stands for a code is the profile's business, and the
          // schema records no mapping to make the substitution from.
          correctionAvailable: false,
          correctionReason:
            "The profile records no code-to-symbol mapping to make the substitution from.",
        }),
      );
    });
  }

  if (currency.representation === "code") {
    // Built from `CURRENCY_SYMBOLS`, so the symbol-glyph set has one owner (E5).
    const writtenAsSymbol = new RegExp(
      `(?<!\\p{L})(?:\\d[\\d.,\\s]*\\s?(?:${CURRENCY_SYMBOLS})|(?:${CURRENCY_SYMBOLS})\\s?\\d[\\d.,\\s]*)(?!\\p{L})`,
      "gu",
    );
    [...text.matchAll(writtenAsSymbol)].forEach((match) => {
      const start = match.index;
      if (start === undefined) return;
      findings.push(
        makeFinding({
          category: "language.currency.representation",
          ruleId: "language/currency",
          profilePath: "language.currency.representation",
          range: { start, end: start + match[0].length, unit: "character" },
          message: "This style writes currency as a code, not a symbol",
          severity: "warning",
          actual: match[0],
          expected: "",
          // Which code stands for a symbol is the profile's business, and the
          // schema records no mapping to make the substitution from.
          correctionAvailable: false,
          correctionReason:
            "The profile records no symbol-to-code mapping to make the substitution from.",
        }),
      );
    });
  }

  /*
   * Currency spacing, on the same "is this the wanted form" comparison as
   * percentage spacing: a rule that skipped the already-correct case reported
   * nothing at all.
   *
   * **Symbols and codes, one rule (C4, G5).** A symbol's spacing is the house's
   * choice (`symbolSpacing`). A code is a word: the schema writes the `code`
   * representation as `GBP 100` (StyleProfile.ts), so a code always wants a
   * single space whatever the symbol setting says, and `GBP100` is found and
   * corrected to `GBP 100`. Each gap therefore carries its own expectation, and
   * the batch key derives from that expectation rather than the profile field,
   * so two gaps wanting different fixes never share a key.
   */
  const symbolWantsSpace = currency.symbolSpacing === "space";
  // The predecessor test sees one character, so the character class alone is
  // enough: for the `R$` compound the character before the gap is the `$`.
  const symbolBefore = new RegExp(`[${CURRENCY_SYMBOL_CHARS}]`, "u");
  const spacingGaps: { start: number; end: number; wantsSpace: boolean }[] = gapsBefore(
    text,
    /\d+(?:[.,]\d+)*/gu,
    symbolBefore,
  )
    .filter((gap) => !isColumnSymbol(text, gap.start, gap.end))
    .map((gap) => ({ ...gap, wantsSpace: symbolWantsSpace }));
  const codeAfter = new RegExp(`(\\d[\\d.,]*)([ \\t]*)(?=(?:${CURRENCY_CODES})\\b)`, "gu");
  [...text.matchAll(codeAfter)].forEach((match) => {
    const amount = match[1] ?? "";
    const gap = match[2] ?? "";
    const start = (match.index ?? 0) + amount.length;
    spacingGaps.push({ start, end: start + gap.length, wantsSpace: true });
  });
  const codeBefore = new RegExp(`(?<!\\p{L})(?:${CURRENCY_CODES})([ \\t]*)(?=\\d)`, "gu");
  [...text.matchAll(codeBefore)].forEach((match) => {
    const gap = match[1] ?? "";
    const start = (match.index ?? 0) + match[0].length - gap.length;
    spacingGaps.push({ start, end: start + gap.length, wantsSpace: true });
  });

  spacingGaps.forEach(({ start, end, wantsSpace }) => {
    const gap = text.slice(start, end);
    if (gap.length > 0 === wantsSpace) return;
    findings.push(
      makeFinding({
        category: "language.currency.spacing",
        ruleId: "language/currency",
        profilePath: "language.currency.symbolSpacing",
        range: { start, end, unit: "character" },
        message: wantsSpace
          ? "A currency amount is separated from its currency by a space"
          : "A currency amount is written tight against its currency",
        severity: "warning",
        actual: gap,
        expected: wantsSpace ? " " : "",
        correctionAvailable: true,
        safeBatchKey: `currencySpacing:${wantsSpace ? "space" : "tight"}`,
      }),
    );
  });

  /*
   * Magnitude.
   *
   * **There is deliberately no separator check here.** `typography` owns both
   * separators document-wide (owner decision D2), and adding a second currency-
   * scoped owner for the same characters would be ND-2 all over again: two rules
   * writing over one offset, and a planner entitled to refuse the whole plan. The
   * currency profile's own separator fields are removed for the same reason the
   * number profile's were — one owner, one setting.
   *
   * Reported, never corrected.
   *
   * Abbreviating `4,200,000` as `4.2m` does not restate the figure — it replaces it
   * with a rounded one. And expanding `4.2m` needs the tool to decide which magnitude
   * the author meant, which is the guess the currency rule exists not to make. The
   * finding names the convention and stops.
   */
  const markerBefore = new RegExp(`(?:${CURRENCY_SYMBOLS})|(?:${CURRENCY_CODES})$`, "u");

  currencyAmounts(text, markerBefore).forEach(({ run, runStart, suffix }) => {
    if (currency.magnitude === "asWritten") return;
    const digits = run.replace(/\D/gu, "").length;
    const abbreviated = suffix !== undefined;
    if (currency.magnitude === "full" && abbreviated) {
      findings.push(
        makeFinding({
          category: "language.currency.magnitude",
          ruleId: "language/currency",
          profilePath: "language.currency.magnitude",
          range: { start: runStart, end: runStart + run.length, unit: "character" },
          message: "This style writes amounts in full, not abbreviated",
          severity: "warning",
          actual: run,
          expected: "",
          correctionAvailable: false,
          correctionReason:
            "Expanding an abbreviation needs the tool to decide which magnitude the author meant.",
        }),
      );
      return;
    }
    if (currency.magnitude !== "full" && digits >= 4) {
      findings.push(
        makeFinding({
          category: "language.currency.magnitude",
          ruleId: "language/currency",
          profilePath: "language.currency.magnitude",
          range: { start: runStart, end: runStart + run.length, unit: "character" },
          message: `This style abbreviates amounts of ${currency.magnitude}`,
          severity: "warning",
          actual: run,
          expected: "",
          correctionAvailable: false,
          correctionReason:
            "Abbreviating an amount replaces the figure with a rounded one, which a formatting rule must not do.",
        }),
      );
    }
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/** One amount run, the offset it starts at, and any magnitude suffix after it. */
interface CurrencyAmount {
  readonly run: string;
  readonly runStart: number;
  readonly suffix: string | undefined;
}

/*
 * The currency markers this rule recognises, as regex source built once and
 * shared by every check (E5, GA-8).
 *
 * **One source per list, and the reason.** Before this, the symbol-representation
 * regex hard-coded its own copy of the code list while the magnitude marker read
 * `CURRENCY_CODES`, so a code recognised by one check could be invisible to the
 * other — exactly the divergence the audit's `GA-8` rider forbids. Both the
 * representation regexes and the magnitude marker are now built from these two
 * constants.
 */

/** The ISO 4217 codes this rule recognises, as a regex alternation. */
const CURRENCY_CODES =
  "USD|EUR|GBP|JPY|AUD|CAD|CHF|SEK|NOK|DKK|INR|CNY|BRL|ZAR|KRW|MXN|SGD|HKD|NZD|TRY|AED|SAR|PLN|THB|IDR|MYR|PHP|VND|CZK|HUF|ILS|CLP|COP|ARS|EGP|NGN|UAH|RON|BGN|ISK";

/**
 * The single-character currency symbols this rule recognises.
 *
 * Kept apart from the compound symbols because a character class reads each
 * character independently: `R` and `$` in a class would be two symbols, and the
 * `R` of an ordinary word would match. `R$` is added only where a symbol *group*
 * is built.
 */
/** The others have no symbol to write instead. */
const CODES_WITH_SYMBOL = "USD|GBP|EUR|JPY|CNY|INR|KRW|BRL|ZAR";
const CURRENCY_SYMBOL_CHARS = "$£€¥₹₩";

/** The currency symbol group: single characters plus the `R$` compound. */
const CURRENCY_SYMBOLS = `[${CURRENCY_SYMBOL_CHARS}]|R\\$`;

/**
 * Every digit run written immediately after a currency marker.
 *
 * The marker may be separated from the amount by the gap the spacing rule also
 * measures. A run with no marker before it is not a currency amount, so
 * `10 items` and `2026-05-31` never reach the checks below — the same reason the
 * unit rule builds its marker list from the profile rather than from a shape.
 */
function currencyAmounts(text: string, marker: RegExp): CurrencyAmount[] {
  const amounts: CurrencyAmount[] = [];
  const markerSource = marker.source;
  [...text.matchAll(/\d[\d.,\u00a0\u202f ]*/gu)].forEach((match) => {
    /*
     * Trailing separators and spaces are trimmed rather than the run rejected.
     * The pattern deliberately runs through `.` and `,` because they appear
     * *inside* an amount, which means it also swallows the full stop that ends the
     * sentence — and rejecting `£4,200,000.` because it ends in a full stop is
     * exactly how the whole rule ends up silent.
     */
    const run = match[0].replace(/[.,\u00a0\u202f ]+$/u, "");
    if (run.length === 0 || !/\d$/u.test(run)) return;
    const runStart = match.index ?? 0;
    let markerEnd = runStart;
    while (markerEnd > 0 && /[ \t\u00a0\u202f]/.test(text[markerEnd - 1] ?? "")) markerEnd -= 1;
    const before = text.slice(0, markerEnd);
    if (!new RegExp(`(?:${markerSource})$`, "u").test(before)) return;
    amounts.push({
      run,
      runStart,
      suffix: /^[ \t\u00a0\u202f]?(?:bn|million|millions|thousand|thousands|[kmb])(?![A-Za-z])/iu
        .exec(text.slice(runStart + run.length))?.[0]
        .trim(),
    });
  });
  return amounts;
}

/**
 * Match a declared unit name, tolerating an optional trailing plural (E2).
 *
 * A house that declares `kilogram → kg` means the *measurement*, whether the
 * document writes `5 kilogram` or `5 kilograms`: the plural is English grammar,
 * not a different unit. The `s`/`es` is optional, and the Unicode-aware
 * boundary keeps a longer word out (`kilogramme`), so the substitution reports
 * the same finding either way and always replaces the whole word with the
 * declared symbol.
 */
function unitNamePattern(name: string): RegExp {
  const escaped = escapeRegExp(name);
  return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?:s|es)?(?![\\p{L}\\p{N}_])`, "giu");
}

/**
 * Spec §4.2 units.
 *
 * Spacing is a correction; the symbol mapping is reported only, because a named
 * unit and its symbol are equivalent only in the SI-defined cases — everywhere
 * else the mapping is a house convention the tool cannot know.
 */
export function findUnitIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const units = rules.units;
  const wantsSpace = units.valueSpacing === "space";

  /*
   * A number followed by a short word is not always a measurement — "3 items",
   * "2 March" — so the marker is built from the unit symbols the profile has
   * actually declared rather than from "one to four letters".
   *
   * The profile's `units.symbols` record is the only place a house states which
   * words are its units, and it is the same record the capitalisation check
   * below already reads. A shape-based match had no way to consult it, so it
   * reported "3 items" as a unit needing a space and offered to insert one —
   * a confident, wrong correction to prose, on a rule whose whole job is
   * measurements.
   *
   * With no symbols configured there is nothing to match and the rule is
   * silent. That is the honest answer rather than a default list: a house that
   * has not said which words are its units has not asked this rule to fire.
   */
  const symbols = Object.values(units.symbols)
    .map((symbol) => symbol.trim())
    .filter((symbol) => symbol.length > 0);
  if (symbols.length === 0) return findings;

  /*
   * The preferred-rendering half of the map (D4).
   *
   * `units.symbols` is a map from a **named** unit to the **symbol** the house
   * prefers — `kilogram` → `kg`. Until now only the values were read (for
   * spacing) and the keys were used solely to word a capitalisation message, so
   * half the record governed nothing: a document could write "5 kilogram" against
   * a house that says "5 kg" and get no finding at all.
   *
   * This is a *named substitution*, the same shape as a terminology rule, and it
   * is correctable for the same reason: replacing a spelled-out unit with its
   * declared symbol changes no magnitude, so the value survives the edit. The
   * planner builds a `replaceText` and the review shows it for approval.
   *
   * Two guards, both load-bearing:
   *  - A name that already *is* its symbol (`m` → `m`) contributes nothing, or
   *    every occurrence would be reported as its own correction.
   *  - A multi-word name is matched whole, so "second" inside "secondary" is not
   *    a measurement.
   */
  const claimed = new Set<number>();
  Object.entries(units.symbols).forEach(([name, symbol]) => {
    const trimmedName = name.trim();
    const trimmedSymbol = symbol.trim();
    if (trimmedName.length === 0 || trimmedSymbol.length === 0) return;
    // A house that maps a name to itself has expressed no preference, and a
    // case-only difference belongs to the capitalisation check below.
    if (trimmedName.toLowerCase() === trimmedSymbol.toLowerCase()) return;

    findMatches(text, unitNamePattern(trimmedName)).forEach((range) => {
      // Already preferred — the document wrote the symbol, so nothing to say.
      if (text.slice(range.start, range.end).toLowerCase() === trimmedSymbol.toLowerCase()) return;
      if ([...claimed].some((start) => start < range.end && range.start < start + 1)) return;
      claimed.add(range.start);
      findings.push(
        makeFinding({
          category: "language.unit.preferredSymbol",
          ruleId: "language/units",
          profilePath: `language.units.symbols.${trimmedName}`,
          range: makeRange(range),
          message: `Use “${trimmedSymbol}” instead of “${text.slice(range.start, range.end)}”`,
          severity: "warning",
          actual: text.slice(range.start, range.end),
          expected: trimmedSymbol,
          // Safe because a unit's name and its symbol denote the same quantity:
          // the edit is a restatement, never a change of magnitude. The unit
          // spacing check above deliberately makes no such claim, because
          // inserting a space *does* alter the written form.
          correctionAvailable: true,
          safeBatchKey: `unitSymbol:${trimmedName}:${trimmedSymbol}`,
        }),
      );
    });
  });
  // Longest first, so "mg" is preferred over "g" where both are declared, and
  // every alternative is bounded so `10kg.` cannot match on the `k`.
  const alternatives = [...new Set(symbols)]
    .sort((left, right) => right.length - left.length)
    .map(escapeRegExp)
    .join("|");
  gapsBefore(text, new RegExp(`(?:${alternatives})(?![\\p{L}\\p{N}])`, "gu")).forEach(
    ({ start, end }) => {
      const gap = text.slice(start, end);
      // Skip only when the gap already *is* the wanted form. The other two
      // spacing rules read the same way; an inverted comparison here made this
      // rule fire on every correctly-spaced unit and stay silent on every
      // tight one, which is the exact inverse of what it exists to do.
      if (gap.length > 0 === wantsSpace) return;
      findings.push(
        makeFinding({
          category: "language.unit.spacing",
          ruleId: "language/units",
          profilePath: "language.units.valueSpacing",
          range: { start, end, unit: "character" },
          message: wantsSpace
            ? "A unit is separated from its value by a space"
            : "A unit is written tight against its value",
          severity: "warning",
          actual: gap,
          expected: wantsSpace ? " " : "",
          correctionAvailable: true,
          safeBatchKey: `unitSpacing:${units.valueSpacing}`,
        }),
      );
    },
  );

  if (units.capitalisation === "lower") {
    Object.keys(units.symbols).forEach((name) => {
      const symbol = units.symbols[name];
      if (symbol === undefined) return;
      const wrong = symbol.toUpperCase();
      // A symbol with no case (`m`, `s`) has nothing to flag.
      if (wrong === symbol) return;
      findMatches(text, termPattern(wrong, true, true)).forEach((range) => {
        findings.push(
          makeFinding({
            category: "language.unit.capitalisation",
            ruleId: "language/units",
            profilePath: "language.units.capitalisation",
            range: makeRange(range),
            message: `The symbol for ${name} is written in lower case`,
            severity: "warning",
            actual: text.slice(range.start, range.end),
            expected: symbol,
            // Correctable only because it is a pure case change on a symbol the
            // profile itself declared, which cannot alter the value.
            correctionAvailable: true,
            safeBatchKey: `unitCase:${symbol}`,
          }),
        );
      });
    });
  }

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * Spec §4.2 time-of-day (A4).
 *
 * A digit run (with an optional `:mm`) followed by an `am`/`pm` marker. The
 * leading digit is what keeps the marker honest: without it `am` matches the
 * verb in "I am", so the check is anchored on a time rather than on the two
 * letters, and the case and spacing of the marker are what get reported.
 */
const TIME_MERIDIEM = /(\d{1,2}(?::\d{2})?)([ \t]*)([AaPp][Mm])(?![\p{L}])/gu;

/** A 24-hour clock time, as `17:30`, with no am/pm marker. */
const TIME_TWENTY_FOUR = /(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/gu;

export function findTimeIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const time = rules.time;
  if (time.spacing === undefined && time.meridiemCase === undefined && time.format === undefined) {
    return [];
  }
  const findings: Finding[] = [];

  [...text.matchAll(TIME_MERIDIEM)].forEach((match) => {
    const meridiem = match[3] ?? "";
    const gap = match[2] ?? "";
    const timeStart = match.index ?? 0;
    const meridiemStart = timeStart + match[0].length - meridiem.length;

    if (time.spacing !== undefined) {
      const wantsSpace = time.spacing === "space";
      if (gap.length > 0 !== wantsSpace) {
        findings.push(
          makeFinding({
            category: "language.time.spacing",
            ruleId: "language/time",
            profilePath: "language.time.spacing",
            range: { start: meridiemStart - gap.length, end: meridiemStart, unit: "character" },
            message: wantsSpace
              ? "A time is separated from its am/pm marker by a space"
              : "A time is written tight against its am/pm marker",
            severity: "warning",
            actual: gap,
            expected: wantsSpace ? " " : "",
            correctionAvailable: true,
            safeBatchKey: `timeSpacing:${wantsSpace ? "space" : "tight"}`,
          }),
        );
      }
    }

    if (time.meridiemCase !== undefined) {
      const wanted =
        time.meridiemCase === "upper" ? meridiem.toUpperCase() : meridiem.toLowerCase();
      if (meridiem !== wanted) {
        findings.push(
          makeFinding({
            category: "language.time.meridiemCase",
            ruleId: "language/time",
            profilePath: "language.time.meridiemCase",
            range: {
              start: meridiemStart,
              end: meridiemStart + meridiem.length,
              unit: "character",
            },
            message: `The am/pm marker is written ${
              time.meridiemCase === "upper" ? "in lower case" : "in upper case"
            }`,
            severity: "warning",
            actual: meridiem,
            expected: wanted,
            correctionAvailable: true,
            safeBatchKey: `timeCase:${time.meridiemCase}`,
          }),
        );
      }
    }

    if (time.format === "24") {
      // Anchored on the digits, not the whole match, so the report-only format
      // finding never overlaps the spacing or case findings beside it.
      const digitSpan = match[1] ?? "";
      findings.push(
        makeFinding({
          category: "language.time.format",
          ruleId: "language/time",
          profilePath: "language.time.format",
          range: { start: timeStart, end: timeStart + digitSpan.length, unit: "character" },
          message: "A 12-hour time is written where this house prefers the 24-hour clock",
          severity: "warning",
          actual: digitSpan,
          expected: "",
          correctionAvailable: false,
          correctionReason:
            "Converting to the 24-hour clock means deciding which half of the day the time is in.",
        }),
      );
    }
  });

  if (time.format === "12") {
    [...text.matchAll(TIME_TWENTY_FOUR)].forEach((match) => {
      const start = match.index ?? 0;
      findings.push(
        makeFinding({
          category: "language.time.format",
          ruleId: "language/time",
          profilePath: "language.time.format",
          range: { start, end: start + match[0].length, unit: "character" },
          message: "A 24-hour time is written where this house prefers the 12-hour clock",
          severity: "warning",
          actual: match[0],
          expected: "",
          correctionAvailable: false,
          correctionReason:
            "Converting to the 12-hour clock means deciding whether the time is am or pm.",
        }),
      );
    });
  }

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * A8 — delimiter pairing.
 *
 * An odd number of a delimiter in one paragraph means one is unclosed or one too
 * many. Where the missing one belongs is the author's decision, so this is
 * report-only. The quote glyph counted follows the typography profile, so the
 * check reads the characters the house actually writes; parentheses are always
 * counted.
 *
 * `language.delimiterPairing` is the check's own setting, and it is on by default
 * — the audit had the check always on. A house that writes heavily bracketed prose
 * can turn it off, so the finding names the setting that would silence it rather
 * than the quote style beside it.
 */
export function findDelimiterPairingIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  if (!rules.delimiterPairing) return [];
  const quotes =
    options.doubleQuoteStyle === "straight"
      ? ['"']
      : options.doubleQuoteStyle === "curly"
        ? ["\u201C", "\u201D"]
        : ['"', "\u201C", "\u201D"];
  const checks: readonly (readonly [readonly string[], string])[] = [
    [quotes, "double quotes"],
    [["(", ")"], "parentheses"],
  ];
  const findings: Finding[] = [];

  let lineStart = 0;
  text.split(/[\n\r\v]/).forEach((line, index, lines) => {
    checks.forEach(([glyphs, label]) => {
      const [first] = unpairedMarks(line, glyphs, lines[index + 1]);
      if (first === undefined) return;
      findings.push(
        makeFinding({
          category: "language.delimiterPairing",
          ruleId: "language/delimiterPairing",
          profilePath: "language.delimiterPairing",
          range: { start: lineStart + first, end: lineStart + first + 1, unit: "character" },
          message: `The ${label} in this paragraph do not pair up`,
          severity: "warning",
          actual: text.slice(lineStart + first, lineStart + first + 1),
          expected: "",
          correctionAvailable: false,
          correctionReason:
            "An unclosed delimiter has no single right place to close it; which one is missing is the author's decision.",
        }),
      );
    });
    lineStart += line.length + 1;
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/**
 * A10 — list-item consistency.
 *
 * A document-consistency vote rather than a house standard: the majority
 * convention across the acquired list items is the standard, and an item that
 * deviates is reported. Nothing is rewritten, because the direction of the fix
 * (bring the minority up, or the majority down) is the author's decision. Ties
 * are silent — with no majority there is no standard to compare against.
 */
export function findListPunctuationIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (!rules.lists) return [];
  const items = options.listItems ?? [];

  // Locate each item in order, so the offsets follow the document rather than
  // the node list. An item whose text is not found is skipped rather than
  // guessed at.
  const spans: MatchRange[] = [];
  let cursor = 0;
  items.forEach((item) => {
    const trimmed = item.trim();
    if (trimmed.length === 0) return;
    const at = text.indexOf(trimmed, cursor);
    if (at === -1) return;
    spans.push({ start: at, end: at + trimmed.length });
    cursor = at + trimmed.length;
  });
  if (spans.length < 2) return [];

  const capitalised = spans.map((span) => /^[\p{Lu}]/u.test(text.slice(span.start, span.end)));
  const punctuated = spans.map((span) => /[.;:,]$/.test(text.slice(span.start, span.end)));

  const majority = (votes: readonly boolean[]): boolean | null => {
    const yes = votes.filter(Boolean).length;
    const no = votes.length - yes;
    if (yes === no) return null;
    return yes > no;
  };

  const report = (span: MatchRange, message: string): Finding =>
    makeFinding({
      category: "language.listPunctuation",
      ruleId: "language/listPunctuation",
      profilePath: "language.lists",
      range: makeRange(span),
      message,
      severity: "warning",
      actual: text.slice(span.start, span.end),
      expected: "",
      correctionAvailable: false,
      correctionReason:
        "ToneForge detects the majority convention but does not decide which item is the standard; that is the author's call.",
    });

  const findings: Finding[] = [];
  const capMajority = majority(capitalised);
  const punctMajority = majority(punctuated);
  spans.forEach((span, index) => {
    if (capMajority !== null && capitalised[index] !== capMajority) {
      findings.push(
        report(
          span,
          capMajority
            ? "This list item starts in lower case while most in the list open with a capital"
            : "This list item opens with a capital while most in the list start in lower case",
        ),
      );
    }
    if (punctMajority !== null && punctuated[index] !== punctMajority) {
      findings.push(
        report(
          span,
          punctMajority
            ? "This list item has no end punctuation while most in the list carry one"
            : "This list item carries end punctuation while most in the list do not",
        ),
      );
    }
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}

/** Every language finding, in document order. */
export function findLanguageIssues(options: LanguageCheckOptions): Finding[] {
  return [
    ...findTerminologyIssues(options),
    ...findCapitalisationIssues(options),
    ...findAbbreviationIssues(options),
    ...findNumberIssues(options),
    ...findDateIssues(options),
    ...findCurrencyIssues(options),
    ...findUnitIssues(options),
    ...findTimeIssues(options),
    ...findDelimiterPairingIssues(options),
    ...findListPunctuationIssues(options),
  ].sort((left, right) => left.range.start - right.range.start || left.range.end - right.range.end);
}
