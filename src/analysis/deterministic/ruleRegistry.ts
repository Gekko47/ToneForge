/**
 * The deterministic rule registry.
 *
 * Spec §11. Every deterministic rule is declared here with the profile field it
 * reads, so three questions can be answered mechanically rather than by
 * reading: which rules exist, which profile setting each one consumes, and
 * whether a setting has no rule at all.
 *
 * **Why the declaration and the implementation are separate.** A rule's
 * *identity* — its id, the profile path it reads, the scope it applies to — is
 * metadata the audit needs but the rule body has no use for. Putting the two
 * together would mean every rule's profile path lived inside the function that
 * reads the profile, where the audit cannot see it without executing anything.
 * So the declaration here and the body in `src/rules/` and
 * `src/formatting/`, and `assertEveryProfileFieldIsWired` is what keeps them
 * honest.
 *
 * Boundary rule: the registry may import `core/domain`, `rules`, `formatting`
 * and `shared/utils` — never `ai`, `word`, `taskpane` or `commands`. That is
 * enforced by the ESLint scope over `src/analysis/deterministic/**`.
 */

import type { DeterministicRuleContext, DeterministicPlanContext } from "./contracts";
import type { DeterministicFinding } from "./contracts";
import type { Change } from "../../core/domain/Change";
import { deterministicProfileOf } from "../../core/domain/StyleProfile";
import { findTypographyIssues } from "../../rules/typography";
import {
  findAbbreviationIssues,
  findCapitalisationIssues,
  findCurrencyIssues,
  findDateIssues,
  findDelimiterPairingIssues,
  findListPunctuationIssues,
  findNumberIssues,
  findTerminologyIssues,
  findTimeIssues,
  findUnitIssues,
  type LanguageCheckOptions,
} from "../../rules/language";
import { findFormattingIssues } from "../../formatting/analyzer";
import { findInternalReferenceIssues } from "../../rules/integrity/internalReferences";
import type { DeterministicClassification, Finding } from "../../core/domain/Finding";
import { VARIANT_RULES } from "./rules/variantRules";
import { FORMATTING_RULES } from "./rules/formattingRules";

/*
 * The categories `typography/dashes` is responsible for.
 *
 * `typography.emDashSpacing` was removed under owner decision D3, and the
 * `"space"` representation with it. The list is now short enough to be a literal,
 * but it stays a named constant because the rule's `emits` and its category filter
 * must agree exactly; the registry's own audit asserts that they do.
 */
const DASH_CATEGORIES = ["typography.emDash", "typography.enDashSpacing"] as const;

/** The categories `typography/quotes` is responsible for. */
const QUOTE_CATEGORIES = [
  "typography.doubleQuotes",
  "typography.singleQuotes",
  "typography.apostrophes",
] as const;

/** The categories `typography/numbers` is responsible for — the two separators. */
const NUMBER_CATEGORIES = ["typography.decimalSeparator", "typography.thousandsSeparator"] as const;

/** The number-convention categories `language/numbers` selects from `findNumberIssues`. */
const NUMBER_LANGUAGE_CATEGORIES = [
  "language.number.percentageSpacing",
  "language.number.spelling",
  "language.number.range",
  "language.number.negative",
] as const;

/** The categories `language/terminology` is responsible for. */
const TERMINOLOGY_CATEGORIES = [
  "language.terminology.preferred",
  "language.terminology.missing",
] as const;

/**
 * The categories `language/capitalisation` is responsible for.
 *
 * `language.capitalisation.sentenceCase` was removed under R1/E9: sentence-initial
 * capitalisation is a core Word grammar rule applied everywhere, and the ToneForge
 * copy false-positived on `e.g.`, `i.e.`, `Fig.` and initials. `headingCase`
 * survives because heading case is a house convention Word does not enforce.
 */
const CAPITALISATION_CATEGORIES = [
  "language.capitalisation.properNoun",
  "language.capitalisation.prohibited",
  "language.capitalisation.headingCase",
] as const;

/** The categories `language/abbreviations` is responsible for. */
const ABBREVIATION_CATEGORIES = [
  "language.abbreviation.prohibited",
  "language.abbreviation.firstUse",
  "language.abbreviation.preferredExpanded",
  "language.abbreviation.punctuation",
] as const;

/** The one category `language/dates` owns — a field-ordered date (C6). */
const DATE_FORMAT_CATEGORIES = ["language.date.format"] as const;

/** The one category `language/dateAmbiguous` owns — a numeric, undecidable date (C6). */
const DATE_AMBIGUOUS_CATEGORIES = ["language.date.ambiguous"] as const;

/** The categories `language/currency` is responsible for. */
const CURRENCY_CATEGORIES = [
  "language.currency.representation",
  "language.currency.spacing",
  "language.currency.magnitude",
] as const;

/** The categories `language/units` is responsible for. */
const UNIT_CATEGORIES = [
  "language.unit.spacing",
  "language.unit.capitalisation",
  "language.unit.preferredSymbol",
] as const;

/**
 * The categories `language/time` is responsible for.
 *
 * Spacing and marker case are correctable renderings; the clock-convention
 * category (A4) is report-only and sits here beside them because one rule reads
 * one `language.time` section.
 */
const TIME_CATEGORIES = [
  "language.time.spacing",
  "language.time.meridiemCase",
  "language.time.format",
] as const;

/** The one report-only category `language/delimiterPairing` owns (A8). */
const DELIMITER_CATEGORIES = ["language.delimiterPairing"] as const;

/** The one report-only category `language/listPunctuation` owns (A10). */
const LIST_PUNCTUATION_CATEGORIES = ["language.listPunctuation"] as const;

/** The categories `formatting/body` is responsible for. */
const BODY_CATEGORIES = [
  "formatting.emptyStyle",
  "formatting.bodyStyle",
  "formatting.styleStandard",
] as const;

/** The categories `formatting/lists` is responsible for. */
const LIST_CATEGORIES = ["formatting.listLevel", "formatting.listStyle"] as const;

/**
 * Keep only the findings a rule is responsible for.
 *
 * The three legacy scanners each return every category they know about, so a
 * rule wrapping one of them has to select its own. Without the filter every rule
 * wrapping `findTypographyIssues` would report the same dashes *and* the same
 * quotes, and the report would carry a finding four times over.
 */
function selectCategories(
  findings: readonly { category: string }[],
  categories: readonly string[],
): { category: string }[] {
  const wanted = new Set(categories);
  return findings.filter((finding) => wanted.has(finding.category));
}

/** Run the typography scanner and keep one rule's categories. */
function typography(
  ruleContext: DeterministicRuleContext,
  categories: readonly string[],
): DeterministicFinding[] {
  return selectCategories(
    findTypographyIssues({ text: ruleContext.context.text, rules: ruleContext.policy.typography }),
    categories,
  ) as DeterministicFinding[];
}

/**
 * Run one of the spec §4.2 language scanners and keep one rule's categories.
 *
 * The filter is not optional bookkeeping. Each scanner in `src/rules/language.ts`
 * is a complete check of its own subsection — `findCapitalisationIssues` reports
 * heading case, proper nouns and prohibited capitals — so without selecting,
 * the legacy title-case rule and the expanded capitalisation rule would each
 * report the other's categories and the report would carry a finding twice.
 */
function language(
  ruleContext: DeterministicRuleContext,
  scan: (options: LanguageCheckOptions) => Finding[],
  categories: readonly string[],
): DeterministicFinding[] {
  const scanOptions: LanguageCheckOptions = {
    text: ruleContext.context.text,
    rules: ruleContext.policy.language,
  };
  return selectCategories(scan(scanOptions), categories) as DeterministicFinding[];
}

/**
 * Run the formatting scanner and keep one rule's categories.
 *
 * The profile, the structure section and the host capabilities are all passed
 * through rather than being read from the snapshot. That is the spec §10 change:
 * a formatting check with no profile has no standard to compare against, and one
 * that cannot see the capabilities would report a property the host declined to
 * serve as if the document had got it wrong.
 */
function formatting(
  ruleContext: DeterministicRuleContext,
  categories: readonly string[],
): DeterministicFinding[] {
  return selectCategories(
    findFormattingIssues({
      snapshot: ruleContext.context.formatting,
      profile: ruleContext.policy.formatting,
      structure: ruleContext.policy.structure,
      capabilities: ruleContext.context.capabilities,
    }),
    categories,
  ) as DeterministicFinding[];
}

/**
 * Run the A8 delimiter-pairing check (A8).
 *
 * Separate from `language()` because it reads one *typography* setting — the
 * quote glyph the house writes — rather than anything on the language section,
 * and the generic helper passes no typography through.
 */
function delimiters(
  ruleContext: DeterministicRuleContext,
  categories: readonly string[],
): DeterministicFinding[] {
  return selectCategories(
    findDelimiterPairingIssues({
      text: ruleContext.context.text,
      rules: ruleContext.policy.language,
      doubleQuoteStyle: ruleContext.policy.typography.doubleQuotes,
    }),
    categories,
  ) as DeterministicFinding[];
}

/**
 * Run the A10 list-consistency check.
 *
 * The list items come from the acquired node graph — the only place a
 * text-only scanner can learn which paragraphs are list items.
 */
function lists(
  ruleContext: DeterministicRuleContext,
  categories: readonly string[],
): DeterministicFinding[] {
  const listItems = ruleContext.context.nodes
    .filter((node) => node.type === "listItem" && typeof node.text === "string")
    .map((node) => node.text ?? "");
  return selectCategories(
    findListPunctuationIssues({
      text: ruleContext.context.text,
      rules: ruleContext.policy.language,
      listItems,
    }),
    categories,
  ) as DeterministicFinding[];
}

/** The rule groups spec §11 asks the registry to expose. */
export const RULE_GROUPS = [
  "language",
  "typography",
  "formatting",
  "structure",
  "integrity",
] as const;
export type RuleGroup = (typeof RULE_GROUPS)[number];

/** The document structures a rule examines. */
export const RULE_SCOPES = [
  "text",
  "paragraph",
  "list",
  "table",
  "section",
  "headerFooter",
] as const;
export type RuleScope = (typeof RULE_SCOPES)[number];

export interface DeterministicRule {
  /** Stable, and the value a finding's `ruleId` carries. */
  id: string;
  group: RuleGroup;
  scope: RuleScope;
  /**
   * The rule's headline category — the one the UI groups by and the one a
   * profile setting is named after.
   */
  category: string;
  /**
   * Every finding category the rule can emit, `category` included.
   *
   * Needed because one rule often produces several closely related categories
   * (`typography/dashes` emits emDash and enDashSpacing). The engine filters a
   * shared body function's output by this list, which is what lets every rule
   * wrap the same underlying scanner while remaining separately auditable.
   * Defaults to `[category]` when a rule emits one.
   */
  emits?: readonly string[];
  /**
   * The categories the rule's `analyze` filter selects from its scanner.
   *
   * The same value the rule passes to the scanner, declared here so the audit
   * can assert it agrees with `emits`. Without it the filter lives only inside
   * the `analyze` closure, where no test can see it — which is how
   * `language.currency.separator` sat in a filter for a category no rule emits.
   * The invariant the audit enforces is `emits == [category, ...filterCategories]`.
   */
  filterCategories: readonly string[];
  /**
   * The profile fields this rule reads.
   *
   * This is the audit's input, and it is declared rather than derived. The
   * alternative — inferring it by diffing what a rule reads against what a
   * profile has — cannot distinguish "this rule reads the whole typography
   * section" from "this rule reads one field", which is the difference between
   * a rule that is wired and one that happens to work.
   */
  profilePaths: readonly string[];
  /** Profile-free rules opt out; findings may declare a classification (Batch 13). */
  requiresProfile?: boolean;
  classification?: DeterministicClassification;
  /**
   * Whether a finding from this rule can be corrected by the planner.
   *
   * Declared here rather than left to the rule, because batch approval and the
   * review UI both need the answer before any finding exists, and a rule that
   * produced a correction the planner cannot build would otherwise advertise
   * "Approve" for something Apply will refuse.
   */
  correctable: boolean;
  /**
   * Run the rule over the acquired context.
   *
   * Optional in the type and required in practice: a rule that cannot run yet
   * is declared with `analyze` undefined and a reason in `description`, which
   * is visible to the audit rather than silently absent from the registry.
   */
  analyze?: (context: DeterministicRuleContext) => DeterministicFinding[];
  /**
   * Build the correction for a finding, when the rule is `correctable`.
   *
   * Implemented in `src/changes/deterministicChanges.ts` rather than here,
   * because `src/changes/` is forbidden from importing `src/analysis/**` and a
   * planner function living here could not be called from the planner at all.
   */
  plan?: (finding: DeterministicFinding, context: DeterministicPlanContext) => Change[];
}

/**
 * Profile fields that are recorded but drive no check.
 * Spec §5: "Do not add UI settings that no rule reads." A field listed here is
 * an explicit, reviewed exception rather than an oversight. The list is the
 * reason the audit can insist every field is either wired *or* excused.
 *
 * **Not empty, and that is the point.** `language.locale` was the only entry
 * until D5 made it a live input — it supplies the default numeric date shape in
 * `findDateIssues` — and the list went back to empty. An empty list is a claim
 * that every profile field is read by something. It was true, and it hid two
 * problems: a field can be *absent from this list and from `PROFILE_FIELD_PATHS`*
 * entirely, in which case no audit can see it.
 *
 * `houseStyle.spellingVariant` is the field that was invisible. No rule reads
 * it, and its own comment in `PROFILE_FIELD_PATHS` said `METADATA_ONLY_PROFILE_PATHS`
 * was "the place a field with no rule says so" — while the list was empty and the
 * field was absent from the profile list too. The decision existed as prose and
 * nowhere else. It is listed in both places now, and
 * `tests/unit/analysis/deterministic/profileBehaviour.test.ts` walks the schemas
 * so the next such field fails rather than passing unnoticed.
 *
 * `houseStyle.capitalization.titleCaseWords` joins it under E7 (ADR-0129). The
 * legacy title-case rule is deleted and `language.capitalisation.properNouns` —
 * which performs the same operation — is its owner. The field stays readable so a
 * stored list is not silently lost, and `resolveResolvedPolicy` folds it into
 * `properNouns`, so a profile authored under the old editor keeps producing the
 * findings it always did. No rule reads the field directly, which is exactly why
 * it is listed here.
 */
export const METADATA_ONLY_PROFILE_PATHS: readonly string[] = [
  "houseStyle.capitalization.titleCaseWords",
  "houseStyle.spellingVariant",
];

/**
 * Every field a deterministic profile exposes, as dotted paths.
 *
 * Written out rather than walked from the schema. A schema walk would produce
 * the paths for `Record` and `z.array` members as opaque entries and could not
 * tell an authored setting from a derived one — so a field nobody could ever
 * read would look wired, which is the failure the audit exists to prevent.
 */
export const PROFILE_FIELD_PATHS: readonly string[] = [
  // Language conventions (spec §4.2).
  "language.terminology",
  "language.legacyPreferredTerminology",
  "language.bannedTerms",
  "language.requiredTerms",
  "language.capitalisation.properNouns",
  "language.capitalisation.prohibitedCapitalised",
  "language.capitalisation.headingCase",
  "language.abbreviations.approved",
  "language.abbreviations.preferredExpanded",
  "language.abbreviations.requireFirstUseExpansion",
  "language.abbreviations.prohibitedVariants",
  "language.abbreviations.punctuation",
  // No `decimalSeparator` / `thousandsSeparator`: those were declared here as well
  // as in `typography` (owner decision D2), and two owners for one behaviour meant
  // two rules reporting the same character. `typography` owns both separators and
  // the fields were removed from `NumberProfileSchema` rather than left inert.
  "language.numbers.percentageSpacing",
  "language.numbers.numberWordThreshold",
  "language.numbers.negativeNumber",
  "language.numbers.rangeStyle",
  "language.dates.formats",
  "language.dates.requireUnambiguous",
  "language.currency.representation",
  "language.currency.symbolSpacing",
  "language.currency.magnitude",
  "language.units.valueSpacing",
  "language.units.capitalisation",
  "language.units.symbols",
  "language.time.spacing",
  "language.time.meridiemCase",
  "language.time.format",
  "language.lists",
  "language.delimiterPairing",
  "language.locale",

  /*
   * House style (spec §4.3).
   *
   * This list previously named no `houseStyle` field at all, which is exactly why
   * the registry audit could not see ND-13: `houseStyle.preferredTerminology` and
   * `houseStyle.bannedTerms` were two user-facing, persisting, validated fields
   * that no rule reached, and the one mechanism designed to catch an unreachable
   * field was not looking at this section.
   *
   * `houseStyle.capitalization.sentenceCase` was deleted with its rule and its
   * toggle (ADR-0125). `language.capitalisation.sentenceCase` was deleted under
   * R1/E9. Neither is listed now, deliberately: sentence-initial capitalisation is
   * Word's grammar rule, and `language.capitalisation.headingCase` governs the
   * house convention for headings.
   *
   * Both fields that remain here are listed in `PROFILE_FIELD_PATHS` *and*
   * excused in `METADATA_ONLY_PROFILE_PATHS`. Being listed and excused is the
   * honest statement; being absent from both lists, which is what `spellingVariant`
   * once was, is a silence.
   *
   * `spellingVariant` is carried in a persisted profile and round-trips through
   * the editor, but no rule reads it — spec §4.3 removed the US/UK variant table
   * that would have.
   *
   * `titleCaseWords` is the legacy list E7 (ADR-0129) folded into
   * `language.capitalisation.properNouns`. No rule reads it; the resolver folds it
   * so a stored list keeps producing findings. The field stays readable so nothing
   * a house authored is silently discarded.
   */
  "houseStyle.capitalization.titleCaseWords",
  "houseStyle.spellingVariant",

  // Typography (spec §5).
  "typography.emDash",
  "typography.enDashSpacing",
  "typography.doubleQuotes",
  "typography.singleQuotes",
  "typography.apostrophes",
  "typography.decimalSeparator",
  "typography.thousandsSeparator",
  "typography.ellipsis",
  "typography.normaliseWhitespace",
  "typography.flagTabs",
  "typography.nonBreakingSpace",
  "typography.slashSpacing",
  "typography.spaceBeforeParenthesis",
  "typography.spaceAfterHyphen",

  // Document formatting (spec §6).
  "formatting.bodyStyle",
  "formatting.titleStyle",
  "formatting.subtitleStyle",
  "formatting.headings",
  "formatting.captions",
  "formatting.lists",
  "formatting.tables",
  "formatting.headersFooters",
  "formatting.page",

  // Document structure (spec §4.1, §10.2).
  "structure.allowSkippedHeadingLevels",
  "structure.maxHeadingLevel",
  "structure.reportEmptyHeadings",
  "structure.reportUnknownStyles",

  // Style variant families (Batches 20+; sparse optional sections).
  "variants.units.internalConsistency",
  "variants.units.systemMix",
  "variants.numbers.internalConsistency",
  "variants.punctuation.serialComma",
  "variants.capitalisation.internalConsistency",
  "variants.abbreviations.internalConsistency",
  "variants.spelling.internalConsistency",
  "variants.spelling.enforceLocale",
  "variants.spelling.exceptions",
  "variants.spelling.preferred",
  "variants.citation.style",
  "variants.citation.internalConsistency",
  "variants.usage.contractions",
  "variants.usage.firstPerson",
  "variants.usage.fragmentsInLists",
  "variants.usage.passive",
];

/**
 * The rules as they stand.
 *
 * The typography, house-style and formatting bodies are attached here; the
 * language-convention and structural rules that have no body yet are declared
 * so the audit has something to check against, and a rule with no `analyze` is
 * visibly incomplete rather than invisible.
 *
 * **Why the bodies are attached here rather than called directly by the
 * engine.** The audit in `ruleRegistry.test.ts` reads this array. If the engine
 * called `findTypographyIssues` itself, the registry would describe a rule set
 * that nothing consults, and the audit could pass while the engine ran
 * something else entirely. Dispatching through `analyze` is what makes the audit
 * a statement about the running engine rather than about a declaration.
 */
export const DETERMINISTIC_RULES: readonly DeterministicRule[] = [
  {
    id: "typography/dashes",
    group: "typography",
    scope: "text",
    category: "typography.emDash",
    emits: [...DASH_CATEGORIES],
    filterCategories: [...DASH_CATEGORIES],
    profilePaths: [...DASH_CATEGORIES],
    correctable: true,
    analyze: (ruleContext) => typography(ruleContext, DASH_CATEGORIES),
  },
  {
    id: "typography/quotes",
    group: "typography",
    scope: "text",
    category: "typography.doubleQuotes",
    emits: ["typography.doubleQuotes", "typography.singleQuotes", "typography.apostrophes"],
    filterCategories: [...QUOTE_CATEGORIES],
    profilePaths: ["typography.doubleQuotes", "typography.singleQuotes", "typography.apostrophes"],
    correctable: true,
    analyze: (ruleContext) => typography(ruleContext, QUOTE_CATEGORIES),
  },
  {
    id: "typography/ellipsis",
    group: "typography",
    scope: "text",
    category: "typography.ellipsis",
    filterCategories: ["typography.ellipsis"],
    profilePaths: ["typography.ellipsis"],
    correctable: true,
    analyze: (ruleContext) => typography(ruleContext, ["typography.ellipsis"]),
  },
  {
    /*
     * The two separators, and only the two separators (E6).
     *
     * **ND-2, resolved.** This rule previously ran the typography scanner *and*
     * `findNumberIssues`, and both reported the same separator at the same
     * offset. Two changes over one range is a plan the conflict detector is
     * entitled to refuse, so one document defect could block unrelated
     * corrections.
     *
     * Owner decision D2 settles the ownership question: `typography.decimalSeparator`
     * owns the decimal separator and `typography.thousandsSeparator` owns the
     * group separator. They are distinct behaviours, not duplicates — `1.00` is a
     * decimal, `1,000` is a group — and both stay here, where the structural
     * group-mark guard that tells them apart already lives.
     *
     * **E6 takes the number *conventions* off this rule** and gives them to
     * `language/numbers`. Four of the six categories this rule used to emit were
     * `language.number.*`, driven by `language.numbers.*`: a `language.number.range`
     * finding reported `ruleId: "typography/numbers"` while its category and its
     * profile path both said `language`. The split makes the rule id, the category
     * and the profile path agree, which is what the registry audit asserts.
     */
    id: "typography/numbers",
    group: "typography",
    scope: "text",
    category: "typography.decimalSeparator",
    emits: [...NUMBER_CATEGORIES],
    filterCategories: [...NUMBER_CATEGORIES],
    profilePaths: ["typography.decimalSeparator", "typography.thousandsSeparator"],
    correctable: true,
    analyze: (ruleContext) => typography(ruleContext, NUMBER_CATEGORIES),
  },
  {
    /*
     * The number conventions (E6).
     *
     * `language.numbers.*` governs how a number is *written* — the percentage gap,
     * the threshold below which it is spelled out, the range style and the
     * negative-number form — as opposed to the two separators `typography/numbers`
     * owns. The category namespace, the rule id and the profile path are all
     * `language`, so a finding's identity no longer straddles two families.
     *
     * Mixed, deliberately: the percentage spacing and the negative-number form are
     * correctable, while spelling a numeral out and rewriting a range as words are
     * reported without a correction — the per-finding `correctionAvailable` is what
     * the review reads.
     */
    id: "language/numbers",
    group: "language",
    scope: "text",
    category: "language.number.percentageSpacing",
    emits: [...NUMBER_LANGUAGE_CATEGORIES],
    filterCategories: [...NUMBER_LANGUAGE_CATEGORIES],
    profilePaths: [
      "language.numbers.percentageSpacing",
      "language.numbers.numberWordThreshold",
      "language.numbers.negativeNumber",
      "language.numbers.rangeStyle",
    ],
    correctable: true,
    analyze: (ruleContext) => language(ruleContext, findNumberIssues, NUMBER_LANGUAGE_CATEGORIES),
  },
  {
    id: "typography/whitespace",
    group: "typography",
    scope: "text",
    category: "typography.whitespace",
    filterCategories: ["typography.whitespace"],
    profilePaths: [
      "typography.normaliseWhitespace",
      "typography.flagTabs",
      "typography.nonBreakingSpace",
    ],
    correctable: true,
    analyze: (ruleContext) => typography(ruleContext, ["typography.whitespace"]),
  },
  {
    id: "typography/punctuation",
    group: "typography",
    scope: "text",
    category: "typography.punctuation",
    filterCategories: ["typography.punctuation"],
    profilePaths: [
      "typography.slashSpacing",
      "typography.spaceBeforeParenthesis",
      "typography.spaceAfterHyphen",
    ],
    correctable: true,
    // T9 added the five spacing settings to `typography.ts` but this rule was
    // never given a body, so the settings it declares were readable and did
    // nothing. The body is the whole of the fix: a rule that reads a profile
    // section is the claim that the section is wired.
    analyze: (ruleContext) => typography(ruleContext, ["typography.punctuation"]),
  },
  {
    id: "language/terminology",
    group: "language",
    scope: "text",
    category: "language.terminology.preferred",
    emits: ["language.terminology.preferred", "language.terminology.missing"],
    filterCategories: [...TERMINOLOGY_CATEGORIES],
    profilePaths: [
      "language.terminology",
      "language.legacyPreferredTerminology",
      "language.requiredTerms",
    ],
    /*
     * Mixed, deliberately. The substitution and banned-term findings are correctable;
     * `language.terminology.missing` is not, because a required term that is absent
     * has no text to rewrite and inventing a sentence to contain it would be the tool
     * writing the author's prose. It is reported so the reader knows the house expects
     * the term, and the per-finding `correctionAvailable` is what the review reads.
     */
    correctable: true,
    // Only the substitution category here. A banned term is a separate rule below,
    // and a rule that emitted both would report every banned term twice.
    analyze: (ruleContext) => language(ruleContext, findTerminologyIssues, TERMINOLOGY_CATEGORIES),
  },
  {
    id: "language/banned",
    group: "language",
    scope: "text",
    /*
     * The category is `language.terminology.banned`, beside its two siblings
     * `language.terminology.preferred` and `language.terminology.missing` (E4).
     * The rule id stays `language/banned` — it is the stable identity the pane
     * groups on, and the audit asked for the namespace, not the id, to move.
     */
    category: "language.terminology.banned",
    emits: ["language.terminology.banned"],
    filterCategories: ["language.terminology.banned"],
    profilePaths: ["language.bannedTerms"],
    correctable: true,
    analyze: (ruleContext) =>
      language(ruleContext, findTerminologyIssues, ["language.terminology.banned"]),
  },
  {
    id: "language/capitalisation",
    group: "language",
    scope: "text",
    category: "language.capitalisation.properNoun",
    emits: [...CAPITALISATION_CATEGORIES],
    filterCategories: [...CAPITALISATION_CATEGORIES],
    profilePaths: [
      "language.capitalisation.properNouns",
      "language.capitalisation.prohibitedCapitalised",
      /*
       * This declaration used to be a false claim. `headingCase` was named here
       * while `findCapitalisationIssues` never read it, which is why the §11 audit
       * reported every field as wired and why this rule could not be caught: the
       * guard counts a field as covered when a rule with a body *claims* it, and a
       * claim is not a read. It is now genuinely read, by `checkHeadingCase`.
       */
      "language.capitalisation.headingCase",
    ],
    correctable: true,
    analyze: (ruleContext) =>
      language(ruleContext, findCapitalisationIssues, CAPITALISATION_CATEGORIES),
  },
  {
    id: "language/abbreviations",
    group: "language",
    scope: "text",
    category: "language.abbreviation.prohibited",
    emits: [
      "language.abbreviation.prohibited",
      "language.abbreviation.firstUse",
      "language.abbreviation.preferredExpanded",
      "language.abbreviation.punctuation",
    ],
    filterCategories: [...ABBREVIATION_CATEGORIES],
    profilePaths: [
      "language.abbreviations.approved",
      "language.abbreviations.preferredExpanded",
      "language.abbreviations.requireFirstUseExpansion",
      "language.abbreviations.prohibitedVariants",
      "language.abbreviations.punctuation",
    ],
    correctable: true,
    analyze: (ruleContext) =>
      language(ruleContext, findAbbreviationIssues, ABBREVIATION_CATEGORIES),
  },
  /*
   * The date rule is split in two (C6, G6), because the two categories it used
   * to share carry opposite answers. `language/dateAmbiguous` is report-only: a
   * `numeric` date is the same string whether it names 5 March or 5 May, so no
   * rewrite can be proven to preserve the day. `language/dates` is correctable:
   * a field-ordered date (`dmy`, `mdy`, `year-first`, `day-month-year`) fixes
   * which field is the day, so it can be restated in the house's shape. The
   * registry's `correctable` flag is per-rule, so the honest declaration is one
   * rule each rather than one rule that could never be both.
   *
   * `language.locale` is declared on the format rule (D5), and the declaration
   * was not optional bookkeeping — `unwiredProfilePaths()` failed until it was
   * claimed. `findDateIssues` already consulted the locale, but the registry
   * counts a field as wired only when a rule with a body claims it in
   * `profilePaths`. Leaving it off would have re-established exactly the
   * "reviewed exception" that D5 exists to end.
   */
  {
    id: "language/dateAmbiguous",
    group: "language",
    scope: "text",
    category: "language.date.ambiguous",
    emits: [...DATE_AMBIGUOUS_CATEGORIES],
    filterCategories: [...DATE_AMBIGUOUS_CATEGORIES],
    profilePaths: [
      "language.dates.requireUnambiguous",
      "language.dates.formats",
      "language.locale",
    ],
    requiresProfile: false,
    classification: "possible_inconsistency",
    // Reported, never corrected: `05/03/2026` is the same string whether it names
    // 5 March or 5 May, so guessing the order would change which day it names.
    correctable: false,
    analyze: (ruleContext) => language(ruleContext, findDateIssues, DATE_AMBIGUOUS_CATEGORIES),
  },
  {
    id: "language/dates",
    group: "language",
    scope: "text",
    category: "language.date.format",
    emits: [...DATE_FORMAT_CATEGORIES],
    filterCategories: [...DATE_FORMAT_CATEGORIES],
    profilePaths: ["language.dates.formats", "language.locale"],
    // Correctable when the found date's field order is known: the rule writes the
    // reformatted date into `expected`. A `numeric` source carries
    // `correctionAvailable: false` and a reason, so the per-finding flag, not
    // this declaration, is what the planner obeys.
    correctable: true,
    analyze: (ruleContext) => language(ruleContext, findDateIssues, DATE_FORMAT_CATEGORIES),
  },
  {
    id: "language/currency",
    group: "language",
    scope: "text",
    category: "language.currency.representation",
    emits: [
      "language.currency.representation",
      "language.currency.spacing",
      "language.currency.magnitude",
    ],
    filterCategories: [...CURRENCY_CATEGORIES],
    profilePaths: [
      "language.currency.representation",
      "language.currency.symbolSpacing",
      "language.currency.magnitude",
    ],
    correctable: true,
    analyze: (ruleContext) => language(ruleContext, findCurrencyIssues, CURRENCY_CATEGORIES),
  },
  {
    id: "language/units",
    group: "language",
    scope: "text",
    category: "language.unit.spacing",
    emits: [
      "language.unit.spacing",
      "language.unit.capitalisation",
      // D4: the preferred-rendering half of the symbol map. Before this, the
      // record's *keys* were read only to word a capitalisation message, so a
      // house that said "kilogram → kg" got no finding for a document that wrote
      // "5 kilogram".
      "language.unit.preferredSymbol",
    ],
    filterCategories: [...UNIT_CATEGORIES],
    profilePaths: [
      "language.units.valueSpacing",
      "language.units.capitalisation",
      "language.units.symbols",
    ],
    correctable: true,
    analyze: (ruleContext) => language(ruleContext, findUnitIssues, UNIT_CATEGORIES),
  },
  {
    id: "language/time",
    group: "language",
    scope: "text",
    category: "language.time.spacing",
    emits: ["language.time.spacing", "language.time.meridiemCase", "language.time.format"],
    filterCategories: [...TIME_CATEGORIES],
    profilePaths: ["language.time.spacing", "language.time.meridiemCase", "language.time.format"],
    // Correctable for spacing and marker case; the format category carries
    // `correctionAvailable: false` and a stated reason.
    correctable: true,
    analyze: (ruleContext) => language(ruleContext, findTimeIssues, TIME_CATEGORIES),
  },
  {
    id: "language/delimiterPairing",
    group: "language",
    scope: "text",
    category: "language.delimiterPairing",
    emits: [...DELIMITER_CATEGORIES],
    filterCategories: [...DELIMITER_CATEGORIES],
    // Its own switch, and the quote style that decides which glyph it counts.
    profilePaths: ["language.delimiterPairing", "typography.doubleQuotes"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) => delimiters(ruleContext, DELIMITER_CATEGORIES),
  },
  {
    id: "language/listPunctuation",
    group: "language",
    scope: "list",
    category: "language.listPunctuation",
    emits: [...LIST_PUNCTUATION_CATEGORIES],
    filterCategories: [...LIST_PUNCTUATION_CATEGORIES],
    profilePaths: ["language.lists"],
    correctable: false,
    analyze: (ruleContext) => lists(ruleContext, LIST_PUNCTUATION_CATEGORIES),
  },
  {
    id: "formatting/body",
    group: "formatting",
    scope: "paragraph",
    category: "formatting.bodyStyle",
    emits: ["formatting.bodyStyle", "formatting.emptyStyle", "formatting.styleStandard"],
    filterCategories: [...BODY_CATEGORIES],
    profilePaths: [
      "formatting.bodyStyle",
      "formatting.titleStyle",
      "formatting.subtitleStyle",
      "formatting.captions",
    ],
    correctable: true,
    analyze: (ruleContext) => formatting(ruleContext, BODY_CATEGORIES),
  },
  {
    id: "formatting/headings",
    group: "formatting",
    scope: "paragraph",
    category: "formatting.headingStyle",
    filterCategories: ["formatting.headingStyle"],
    profilePaths: ["formatting.headings", "structure.maxHeadingLevel"],
    correctable: true,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.headingStyle"]),
  },
  {
    id: "formatting/direct",
    group: "formatting",
    scope: "paragraph",
    category: "formatting.directFormatting",
    filterCategories: ["formatting.directFormatting"],
    profilePaths: ["formatting.bodyStyle"],
    // Declared non-correctable because spec §14.5 forbids a reset that has not
    // proved it will restore style-controlled appearance without erasing the
    // author's emphasis. T12 replaces this with the provenance-gated predicate
    // and flips it per-finding rather than per-rule; the rule-level answer is
    // "not by default" because the safe case is the exception.
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.directFormatting"]),
  },
  {
    id: "formatting/lists",
    group: "formatting",
    scope: "list",
    category: "formatting.listLevel",
    emits: ["formatting.listLevel", "formatting.listStyle"],
    filterCategories: [...LIST_CATEGORIES],
    profilePaths: ["formatting.lists"],
    correctable: true,
    analyze: (ruleContext) => formatting(ruleContext, LIST_CATEGORIES),
  },
  {
    id: "formatting/tables",
    group: "formatting",
    scope: "table",
    category: "formatting.tableStyle",
    filterCategories: ["formatting.tableStyle"],
    profilePaths: ["formatting.tables"],
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.tableStyle"]),
  },
  {
    id: "formatting/page",
    group: "formatting",
    scope: "section",
    category: "formatting.pageSetup",
    filterCategories: ["formatting.pageSetup"],
    profilePaths: ["formatting.page"],
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.pageSetup"]),
  },
  {
    id: "formatting/headersFooters",
    group: "formatting",
    scope: "headerFooter",
    category: "formatting.headerFooter",
    filterCategories: ["formatting.headerFooter"],
    profilePaths: ["formatting.headersFooters"],
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.headerFooter"]),
  },
  {
    id: "structure/headingHierarchy",
    group: "structure",
    scope: "paragraph",
    /*
     * The category is `structure.headingHierarchy` (E8). The rule was always
     * `structure/headingHierarchy` in its group, but its category said
     * `formatting.` — a namespace the finding does not belong to: it reports a
     * document-outline fact, not a paragraph style.
     */
    category: "structure.headingHierarchy",
    filterCategories: ["structure.headingHierarchy"],
    profilePaths: ["structure.allowSkippedHeadingLevels", "structure.maxHeadingLevel"],
    /*
     * Not correctable (ADR-0116). Renumbering a heading rewrites the document
     * outline, and a gap has several legitimate repairs. The rule still declares
     * `correctable: false` rather than being removed, because it still reports
     * a real deviation; `DETERMINISTIC_REPORTED_ONLY_CATEGORIES` is where the
     * registry audit looks to confirm the planner agrees.
     */
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["structure.headingHierarchy"]),
  },
  {
    id: "integrity/emptyHeading",
    group: "integrity",
    scope: "paragraph",
    category: "formatting.emptyHeading",
    filterCategories: ["formatting.emptyHeading"],
    profilePaths: ["structure.reportEmptyHeadings"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    // Reported, never corrected. The only change that would "resolve" an empty
    // heading is a deletion, and a deletion is a structural edit the user may
    // have staged deliberately; restyling it to `Normal` produces a blank body
    // paragraph rather than removing anything. Declared false so the rule-level
    // answer matches what the finding itself says.
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.emptyHeading"]),
  },
  {
    id: "integrity/unknownStyle",
    group: "integrity",
    scope: "paragraph",
    category: "formatting.unknownStyle",
    filterCategories: ["formatting.unknownStyle"],
    profilePaths: ["structure.reportUnknownStyles"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    // Reported, never corrected. A custom style is the author's own document
    // structure; replacing it with a built-in would discard it. The finding says
    // the name is one ToneForge has no table entry for, which is a statement
    // about the recogniser rather than a defect.
    correctable: false,
    analyze: (ruleContext) => formatting(ruleContext, ["formatting.unknownStyle"]),
  },
  {
    id: "integrity/internalReferences",
    group: "integrity",
    scope: "paragraph",
    category: "integrity.reference",
    emits: ["integrity.reference"],
    filterCategories: [],
    profilePaths: [],
    requiresProfile: false,
    classification: "possible_inconsistency",
    correctable: false,
    analyze: (ruleContext) => findInternalReferenceIssues(ruleContext),
  },
  ...VARIANT_RULES,
  ...FORMATTING_RULES,
];

/** Every rule, in declaration order. */
export function allRules(): readonly DeterministicRule[] {
  return DETERMINISTIC_RULES;
}

/**
 * The single category-to-owner lookup over every category each rule can emit.
 *
 * Building it once from `emits ?? [category]` means a secondary category
 * resolves to its owning rule, and a contested category fails at module load
 * rather than silently picking whichever rule appears first.
 */
const CATEGORY_OWNERS: ReadonlyMap<string, DeterministicRule> = (() => {
  const owners = new Map<string, DeterministicRule>();
  DETERMINISTIC_RULES.forEach((rule) => {
    (rule.emits ?? [rule.category]).forEach((category) => {
      const existing = owners.get(category);
      if (existing !== undefined) {
        throw new Error(
          `Category "${category}" is emitted by both "${existing.id}" and "${rule.id}"`,
        );
      }
      owners.set(category, rule);
    });
  });
  return owners;
})();

/** Rules in one group, which is how the Review UI partitions its cards. */
export function rulesInGroup(group: RuleGroup): readonly DeterministicRule[] {
  return DETERMINISTIC_RULES.filter((rule) => rule.group === group);
}

/** Look a rule up by its stable id. */
export function ruleById(id: string): DeterministicRule | undefined {
  return DETERMINISTIC_RULES.find((rule) => rule.id === id);
}

/** Look a rule up by any category its findings can carry. */
export function ruleByCategory(category: string): DeterministicRule | undefined {
  return CATEGORY_OWNERS.get(category);
}

/**
 * Whether a declared profile path is covered by some rule.
 *
 * A rule that reads a whole section (`typography`) covers every field beneath
 * it, so the match is by prefix. A rule that names one field covers only that
 * field, and a path it names by mistake does not silently inherit its parent's
 * coverage.
 */
function isCovered(path: string, covered: readonly string[]): boolean {
  return covered.some((entry) => path === entry || path.startsWith(`${entry}.`));
}

/**
 * Every profile field that no rule reads and no metadata entry excuses.
 *
 * The list the audit asserts is empty. A non-empty result is the spec §11
 * failure mode exactly: a setting the user can change that changes nothing.
 *
 * A rule with no `analyze` does not count as covering anything. The engine
 * dispatches on `analyze` (`rule.analyze === undefined ? [] : ...`), so a
 * declared-but-body-less rule reads no profile field at all — and counting its
 * `profilePaths` here is what let `formatting/tables`, `formatting/page` and
 * `formatting/headersFooters` pass the audit while doing nothing. A rule that
 * cannot run cannot make a setting wired.
 */
export function unwiredProfilePaths(): readonly string[] {
  const covered = DETERMINISTIC_RULES.filter((rule) => rule.analyze !== undefined).flatMap(
    (rule) => [...rule.profilePaths],
  );
  const excused = new Set<string>(METADATA_ONLY_PROFILE_PATHS);
  return PROFILE_FIELD_PATHS.filter(
    (path) => !isCovered(path, covered) && !isCovered(path, [...excused]),
  );
}

/**
 * The rule id and field list a rule declares, for diagnostics.
 *
 * `implemented` says whether the rule has a body. It is here rather than left to
 * a caller counting `analyze` because the interesting question for anyone
 * debugging a missing finding is not "is this rule declared" but "is this rule
 * declared *and* running" — and a summary that omitted the second half answered
 * the wrong question.
 */
export function registrySummary(): readonly {
  id: string;
  group: RuleGroup;
  scope: RuleScope;
  category: string;
  correctable: boolean;
  reads: number;
  requiresProfile: boolean;
  implemented: boolean;
}[] {
  return DETERMINISTIC_RULES.map((rule) => ({
    id: rule.id,
    group: rule.group,
    scope: rule.scope,
    category: rule.category,
    correctable: rule.correctable,
    reads: rule.profilePaths.length,
    requiresProfile: rule.requiresProfile ?? true,
    implemented: rule.analyze !== undefined,
  }));
}

export { validateRuleMetadata } from "./ruleMetadata";

/*
 * `profileOf` is deleted. It was exported, documented as "read the four
 * deterministic sections off a full profile", and did nothing but return its
 * argument — the real implementation is `deterministicProfileOf` in
 * `core/domain`, re-exported below. The name was the misleading part: a caller
 * reading the doc comment would reasonably believe a projection happened.
 *
 * It had no callers, and an exported identity function is worse than no export,
 * because it invites one and the caller cannot tell from the signature that
 * nothing was projected.
 */
export { deterministicProfileOf };
