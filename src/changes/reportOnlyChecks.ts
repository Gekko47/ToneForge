/** Checks that compare the report with itself. The author repairs what they find, in Word. */
export const REPORT_ONLY_CHECKS: readonly string[] = [
  "integrity.reference",
  "integrity.numbering",
  "integrity.notes",
  "integrity.unfinished",
  "integrity.abbreviationFirstUse",
  "integrity.sources",
  // The working is shown; which figure is right is the author's to say.
  "figures.date",
  "figures.sum",
  "figures.table",
  "figures.claim",
  // Variant families are report-only; serial comma stays so under ADR-0154 R4.
  "language.variant.spelling",
  "language.variant.units",
  "language.variant.numbers",
  "language.variant.typography",
  "language.variant.punctuation.serialComma",
  "language.variant.capitalisation",
  "language.variant.abbreviation",
  "language.variant.citation",
  "language.variant.usage",
  "language.variant.names",
];
