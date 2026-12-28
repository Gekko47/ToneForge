/**
 * What a finding group is called, in the profile editor's own words.
 *
 * **Why this module exists.** The findings page used to derive a group's name
 * from the category string — the last dotted segment, with its first letter
 * capitalised. That produced three kinds of wrong label. A camelCase leaf came
 * out as one run-together word (`meridiemCase` → "MeridiemCase"). Different rules
 * shared one visible name, so `language.currency.spacing`, `language.unit.spacing`
 * and `language.time.spacing` all rendered as "Language – Spacing" — three rows a
 * reader could not tell apart. And a rule that emits several categories was named
 * after whichever finding happened to create its bucket, so a `language/time`
 * group holding only clock-convention findings was titled "Spacing".
 *
 * **The name is declared, not derived.** The editor already has words for every
 * one of these checks — the subsection a setting lives under — and a reader
 * triaging a document should meet the same words on the findings page. So the
 * names live here, keyed by the same key the projection groups by (`ruleId`, and
 * the category for the rules whose findings carry their category as their id).
 * [`tests/unit/taskpane/findingLabels.test.ts`](../../tests/unit/taskpane/findingLabels.test.ts)
 * requires a deliberate name for every registered rule and every category it
 * emits, so a rule added without a name fails rather than rendering a fallback.
 *
 * **The fallback is still humanised.** A category outside the table — a future
 * rule, or a finding from a path this module has not heard of — still reads as a
 * sentence (`somethingBlue` → "Something blue") rather than as a key, because a
 * missing name must degrade, not disappear.
 *
 * Pure: no React, no Office, no storage.
 */

/**
 * A named rule, and the names of the categories it can emit.
 *
 * `categories` is optional because a rule whose findings are keyed by their
 * category needs only the one entry — the group name is the category's name.
 */
export interface FindingLabel {
  /** The group heading on the findings page. */
  readonly name: string;
  /** The part of the profile the group belongs to, shown as subtext beneath. */
  readonly parent: string;
  /**
   * Per-category leaf, for the finding card and the pop-over title.
   *
   * The card is about one occurrence, so it names the specific check —
   * "am/pm case" — where the group names the rule — "Time". A rule whose group
   * name is already specific leaves this out.
   */
  readonly categories?: Readonly<Record<string, string>>;
}

/**
 * The labels, keyed by the key the findings projection groups by.
 *
 * Keys are rule ids for the text rules, which stamp their own id onto a finding,
 * and categories for the formatting rules, whose findings carry the category as
 * their `ruleId` ([`analyzer.ts`](../formatting/analyzer.ts)). One table rather
 * than two, because the projection has one lookup and a second table would be a
 * second thing to keep in step.
 */
export const FINDING_LABELS: Readonly<Record<string, FindingLabel>> = {
  // ── Typography ──────────────────────────────────────────────────────
  "typography/dashes": {
    name: "Dashes",
    parent: "Typography",
    categories: { "typography.emDash": "Em dash", "typography.enDashSpacing": "Dash spacing" },
  },
  "typography/quotes": {
    name: "Quotes",
    parent: "Typography",
    categories: {
      "typography.doubleQuotes": "Double quotes",
      "typography.singleQuotes": "Single quotes",
      "typography.apostrophes": "Apostrophes",
    },
  },
  "typography/ellipsis": {
    name: "Ellipsis",
    parent: "Typography",
    categories: { "typography.ellipsis": "Ellipsis" },
  },
  "typography/numbers": {
    name: "Separators",
    parent: "Typography",
    categories: {
      "typography.decimalSeparator": "Decimal separator",
      "typography.thousandsSeparator": "Thousands separator",
    },
  },
  "typography/whitespace": {
    name: "Whitespace and spacing",
    parent: "Typography",
    categories: { "typography.whitespace": "Whitespace" },
  },
  "typography/punctuation": {
    name: "Spacing",
    parent: "Typography",
    categories: { "typography.punctuation": "Symbols and brackets" },
  },

  // ── Language ────────────────────────────────────────────────────────
  "language/terminology": {
    name: "Preferred terminology",
    parent: "Language",
    categories: {
      "language.terminology.preferred": "Preferred term",
      "language.terminology.missing": "Required term absent",
    },
  },
  "language/banned": {
    name: "Banned terms",
    parent: "Language",
    categories: { "language.terminology.banned": "Banned term" },
  },
  "language/capitalisation": {
    name: "Capitalisation",
    parent: "Language",
    categories: {
      "language.capitalisation.properNoun": "Proper noun",
      "language.capitalisation.prohibited": "Forbidden capital",
      "language.capitalisation.headingCase": "Heading case",
    },
  },
  "language/abbreviations": {
    name: "Abbreviations",
    parent: "Language",
    categories: {
      "language.abbreviation.prohibited": "Forbidden abbreviation",
      "language.abbreviation.firstUse": "Expansion on first use",
      "language.abbreviation.preferredExpanded": "Preferred short form",
      "language.abbreviation.punctuation": "Full stops in abbreviations",
    },
  },
  "language/numbers": {
    name: "Numbers",
    parent: "Language",
    categories: {
      "language.number.percentageSpacing": "Percent spacing",
      "language.number.spelling": "Numeral spelled out",
      "language.number.range": "Number range",
      "language.number.negative": "Negative numbers",
    },
  },
  "language/dates": {
    name: "Dates",
    parent: "Language",
    categories: { "language.date.format": "Date format" },
  },
  "language/dateAmbiguous": {
    name: "Dates",
    parent: "Language",
    categories: { "language.date.ambiguous": "Ambiguous date" },
  },
  "language/currency": {
    name: "Currency",
    parent: "Language",
    categories: {
      "language.currency.representation": "Currency written as a code",
      "language.currency.spacing": "Currency spacing",
      "language.currency.magnitude": "Currency magnitude",
    },
  },
  "language/units": {
    name: "Units",
    parent: "Language",
    categories: {
      "language.unit.spacing": "Unit spacing",
      "language.unit.capitalisation": "Unit capitalisation",
      "language.unit.preferredSymbol": "Unit symbol",
    },
  },
  "language/time": {
    name: "Time",
    parent: "Language",
    categories: {
      "language.time.spacing": "Time spacing",
      "language.time.meridiemCase": "am/pm case",
      "language.time.format": "Clock convention",
    },
  },
  "language/delimiterPairing": {
    name: "Delimiter pairing",
    parent: "Language",
    categories: { "language.delimiterPairing": "Unclosed delimiter" },
  },
  "language/listPunctuation": {
    name: "List consistency",
    parent: "Language",
    categories: { "language.listPunctuation": "List item consistency" },
  },
  "language/variantUnits": {
    name: "Unit consistency",
    parent: "Language",
    categories: { "language.variant.units": "Unit presentation" },
  },
  "language/variantNumbers": {
    name: "Number and date consistency",
    parent: "Language",
    categories: { "language.variant.numbers": "Number and date presentation" },
  },
  "language/variantTypography": {
    name: "Typography consistency",
    parent: "Language",
    categories: { "language.variant.typography": "Typography presentation" },
  },
  "language/variantSerialComma": {
    name: "Serial comma",
    parent: "Language",
    categories: {
      "language.variant.punctuation.serialComma": "Serial comma presentation",
    },
  },
  "language/variantCapitalisation": {
    name: "Capitalisation consistency",
    parent: "Language",
    categories: { "language.variant.capitalisation": "Capitalisation presentation" },
  },
  "language/variantAbbreviations": {
    name: "Abbreviation consistency",
    parent: "Language",
    categories: { "language.variant.abbreviation": "Abbreviation presentation" },
  },
  "language/variantCitations": {
    name: "Citation consistency",
    parent: "Language",
    categories: { "language.variant.citation": "Citation presentation" },
  },
  "language/variantNames": {
    name: "Company names",
    parent: "Language",
    categories: { "language.variant.names": "Company name" },
  },
  "language/usageConventions": {
    name: "Usage conventions",
    parent: "Language",
    categories: { "language.variant.usage": "Usage convention" },
  },
  "language/variantSpelling": {
    name: "Spelling consistency",
    parent: "Language",
    categories: { "language.variant.spelling": "Spelling presentation" },
  },

  // ── Document formatting, structure and integrity ────────────────────
  // These findings carry their category as their ruleId, so the category is
  // the group key and the entry is the name.
  "formatting.bodyStyle": { name: "Body style", parent: "Document formatting" },
  "formatting.headingStyle": { name: "Heading styles", parent: "Document formatting" },
  "formatting.styleStandard": { name: "Named styles", parent: "Document formatting" },
  "formatting.emptyStyle": { name: "Unnamed styles", parent: "Document formatting" },
  "formatting.directFormatting": { name: "Direct formatting", parent: "Document formatting" },
  "formatting.listStyle": { name: "List style", parent: "Document formatting" },
  "formatting.listLevel": { name: "List levels", parent: "Document formatting" },
  "formatting.tableStyle": { name: "Tables", parent: "Document formatting" },
  "formatting.headerFooter": { name: "Headers and footers", parent: "Document formatting" },
  "formatting.pageSetup": { name: "Page setup", parent: "Document formatting" },
  "formatting.emptyHeading": { name: "Empty headings", parent: "Document structure" },
  "formatting.unknownStyle": { name: "Unrecognised styles", parent: "Document structure" },
  "integrity/internalReferences": {
    name: "Internal references",
    parent: "Document structure",
    categories: { "integrity.reference": "Internal reference" },
  },
  "integrity/automaticNumbering": {
    name: "Numbering",
    parent: "Document structure",
    categories: { "integrity.numbering": "Numbering" },
  },
  "integrity/notes": {
    name: "Footnote against text",
    parent: "Document structure",
    categories: { "integrity.notes": "Footnote against text" },
  },
  "integrity/unfinished": {
    name: "Unfinished text",
    parent: "Document structure",
    categories: { "integrity.unfinished": "Unfinished text" },
  },
  "integrity/sourceList": {
    name: "Sources against the list",
    parent: "Document structure",
    categories: { "integrity.sources": "Source against the list" },
  },
  "figures/workedAgain": {
    name: "Dates and sums",
    parent: "Substance",
    categories: {
      "figures.date": "Date",
      "figures.sum": "Sum",
      "figures.table": "Table total",
      "figures.claim": "Figure for the claim",
    },
  },
  "integrity/abbreviationFirstUse": {
    name: "Abbreviations not spelled out",
    parent: "Language",
    categories: { "integrity.abbreviationFirstUse": "Abbreviation not spelled out" },
  },
  "formatting.variant.paragraph": { name: "Paragraph consistency", parent: "Document formatting" },
  "formatting.variant.heading": { name: "Heading consistency", parent: "Document formatting" },
  "formatting.variant.caption": { name: "Caption consistency", parent: "Document formatting" },
  "formatting.variant.table": { name: "Table consistency", parent: "Document formatting" },
  "structure.headingHierarchy": { name: "Heading levels", parent: "Document structure" },
};

/** The part of the profile a category's first segment belongs to. */
const PARENTS: Readonly<Record<string, string>> = {
  typography: "Typography",
  language: "Language",
  formatting: "Document formatting",
  structure: "Document structure",
};

/** What an unnamed category's parent falls back to. */
const UNKNOWN_PARENT = "Style";

/**
 * Turn a camelCase or snake_case leaf into a sentence fragment.
 *
 * The fallback for a category with no declared name. `meridiemCase` becomes
 * "Meridiem case" rather than "MeridiemCase": a missing name must degrade into
 * something a reader can parse, never into a key.
 */
export function humanise(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (words === "") return "";
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

/** The parent domain a category belongs to, by its first segment. */
export function parentFor(category: string): string {
  return PARENTS[category.split(".")[0] ?? ""] ?? UNKNOWN_PARENT;
}

/**
 * The heading and subtext a group is rendered with.
 *
 * `key` is the projection's group key: a rule id, or a category for the rules
 * whose findings carry their category as their id. Called with the **group's**
 * key rather than with a finding's category, which is what stops a
 * multi-category rule being named after the first finding that reached it.
 */
export function labelFor(key: string): { ruleName: string; parent: string } {
  const declared = FINDING_LABELS[key];
  if (declared !== undefined) return { ruleName: declared.name, parent: declared.parent };
  const leaf = key.split(/[./]/).pop() ?? key;
  return { ruleName: humanise(leaf), parent: parentFor(key) };
}

/**
 * The name of one category, for a card or a pop-over that is about one finding.
 *
 * Falls back to the group's name, then to the humanised leaf, so a card is never
 * headed by a blank or by a raw key.
 */
export function detailFor(category: string): string {
  const declared = FINDING_LABELS[category];
  if (declared?.categories?.[category] !== undefined) {
    return declared.categories[category];
  }
  const detail = Object.values(FINDING_LABELS)
    .map((label) => label.categories?.[category])
    .find((value) => value !== undefined);
  if (detail !== undefined) return detail;
  const leaf = category.split(".").pop() ?? category;
  return humanise(leaf);
}
