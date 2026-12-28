/**
 * S5 numbers, dates, times and ranges mixing (Batch 21 / R:B2.7).
 *
 * Scans the closed forms in `numberDateText.ts` and reports minority
 * occurrences within each sub-key: separators, dates, times, ranges, percent,
 * currency and ordinals. Ambiguous numeric dates are reported as
 * `possible_inconsistency` only, and a dominant ambiguous date is not a basis
 * for flagging a clear date shape. Numerals-versus-words is excluded: telling
 * `one` from `1` needs role inference this rule does not have.
 */
import type { Finding } from "../../core/domain/Finding";
import {
  resolveVariants,
  type ResolvedNumbersVariants,
} from "../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter, VariantRenderContext } from "./adapter";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import {
  numberRenderContext,
  datePatch,
  numbersExpectation,
  renderPercent,
  renderPercentSpacing,
  type RenderResult,
} from "./numberDatePolicy";
import { COUNT_GROUPS, renderCount } from "./countForms";
import { collectVariantTally, scannersForFamily, type VariantTally } from "./tally";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantRuleContext,
  VariantRulePolicyView,
  VariantScanner,
} from "./types";
import {
  formatClockText,
  formatDateText,
  formatMeridiem,
  groupDigits,
  NUMBER_DATE_SCANNER,
  ordinalNumericFor,
  ordinalWordFor,
  parseDateText,
  parseNumberText,
  parseTimeText,
  type DecimalForm,
  type ThousandsForm,
} from "./numberDateText";

const RULE_ID = "language/variantNumbers";
const CATEGORY = "language.variant.numbers";
const PROFILE_PATH = "variants.numbers.internalConsistency";
const DATE_GROUP = "numbers:date";
const INTERNAL_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const AMBIGUOUS_REASON =
  "An ambiguous date's field order cannot be determined without knowing which part is the day.";

function isThousandsForm(value: string): value is ThousandsForm {
  return value === "none" || value === "comma" || value === "dot" || value === "space";
}

function isDecimalForm(value: string): value is DecimalForm {
  return value === "comma" || value === "dot";
}

function separatorChar(form: string): string {
  if (form === "comma") return ",";
  if (form === "dot") return ".";
  if (form === "space") return " ";
  return "";
}

function renderSeparator(text: string, targetFormId: string, groupKey: string): RenderResult {
  const parsed = parseNumberText(text);
  if (parsed === null) return { manual: "The number could not be read." };
  if (groupKey === "numbers:separator-thousands") {
    if (!isThousandsForm(targetFormId)) {
      return { manual: "That thousands separator cannot be rendered." };
    }
    if (targetFormId !== "none" && targetFormId === parsed.decimal) {
      return {
        manual: "Changing this thousands separator would clash with the decimal separator.",
      };
    }
    const grouped = groupDigits(parsed.integerDigits, separatorChar(targetFormId));
    const fraction =
      parsed.decimal === "none" ? "" : `${separatorChar(parsed.decimal)}${parsed.fractionDigits}`;
    return { text: `${grouped}${fraction}`, exact: true };
  }
  if (!isDecimalForm(targetFormId) || parsed.decimal === "none") {
    return { manual: "That decimal separator cannot be rendered." };
  }
  if (targetFormId === parsed.thousands) {
    return { manual: "Changing this decimal separator would clash with the thousands separator." };
  }
  const grouped = groupDigits(parsed.integerDigits, separatorChar(parsed.thousands));
  return {
    text: `${grouped}${separatorChar(targetFormId)}${parsed.fractionDigits}`,
    exact: true,
  };
}

const RANGE_TEXT =
  /^(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(–|-|to)([ \t\u00a0\u202f]*)(\d+(?:[.,]\d+)?)$/u;

function renderRange(text: string, targetFormId: string): RenderResult {
  const match = RANGE_TEXT.exec(text);
  if (match === null) return { manual: "The range could not be read." };
  const first = match[1] ?? "";
  const gapBefore = match[2] ?? "";
  const gapAfter = match[4] ?? "";
  const second = match[5] ?? "";
  const spaced = match[3] === "to" || gapBefore.length > 0 || gapAfter.length > 0;
  if (targetFormId === "to") return { text: `${first} to ${second}`, exact: true };
  const dash = targetFormId === "en-dash" ? "\u2013" : targetFormId === "hyphen" ? "-" : null;
  if (dash === null) return { manual: "That range notation cannot be rendered." };
  return {
    text: spaced ? `${first} ${dash} ${second}` : `${first}${dash}${second}`,
    exact: true,
  };
}

function renderOrdinal(text: string, targetFormId: string): RenderResult {
  if (targetFormId === "word-ordinal") {
    if (!/^\d+(?:st|nd|rd|th)$/iu.test(text)) return { manual: "The ordinal could not be read." };
    const word = ordinalWordFor(text.toLowerCase());
    if (word === null) {
      return { manual: "This ordinal has no written form in the closed lexicon." };
    }
    return { text: word, exact: true };
  }
  if (targetFormId === "numeric-ordinal") {
    const numeric = ordinalNumericFor(text.toLowerCase());
    if (numeric === null) {
      return { manual: "The written ordinal is not in the closed lexicon." };
    }
    return { text: numeric, exact: true };
  }
  return { manual: "That ordinal form cannot be rendered." };
}

function render(
  occurrence: VariantOccurrence,
  targetFormId: string,
  context?: VariantRenderContext,
): RenderResult {
  const { groupKey, text } = occurrence;
  if (groupKey === "numbers:currency") {
    return { manual: "Converting between currency forms changes how the amount is written." };
  }
  if (groupKey === "numbers:separator-thousands" || groupKey === "numbers:separator-decimal") {
    return renderSeparator(text, targetFormId, groupKey);
  }
  if (groupKey === DATE_GROUP) {
    const parsed = parseDateText(text);
    if (parsed === null) return { manual: "The date could not be read." };
    const formatted = formatDateText(parsed, targetFormId);
    return formatted === null
      ? { manual: "An ambiguous date cannot be rewritten into a chosen shape." }
      : { text: formatted, exact: true };
  }
  if (groupKey === "numbers:time") {
    const parsed = parseTimeText(text);
    if (parsed === null) return { manual: "The time could not be read." };
    const formatted = formatClockText(parsed, targetFormId);
    return formatted === null
      ? { manual: "That clock form cannot be rendered from this time." }
      : { text: formatted, exact: true };
  }
  if (groupKey === "numbers:time-meridiem") {
    const match = /^(.*?)([ \t\u00a0\u202f]*)((?:[ap]\.m\.?|[ap]m))$/iu.exec(text);
    if (match === null) return { manual: "The am/pm marker could not be read." };
    const formatted = formatMeridiem(match[3] ?? "", targetFormId);
    return formatted === null
      ? { manual: "That am/pm style cannot be rendered." }
      : { text: `${match[1] ?? ""}${match[2] ?? ""}${formatted}`, exact: true };
  }
  if (groupKey === "numbers:range") return renderRange(text, targetFormId);
  if (groupKey === "numbers:percent") return renderPercent(text, targetFormId, context);
  if (groupKey === "numbers:percent-spacing") return renderPercentSpacing(text, targetFormId);
  if (groupKey === "numbers:ordinal") return renderOrdinal(text, targetFormId);
  if (COUNT_GROUPS.includes(groupKey)) return renderCount(text, targetFormId);
  return { manual: "That number form cannot be rendered from this occurrence." };
}

const FORM_LABELS: Readonly<Record<string, string>> = {
  none: "No separator",
  comma: "Comma separator",
  dot: "Dot separator",
  space: "Space separator",
  iso: "ISO date (2026-12-25)",
  "day-first": "Day first (25/12/2026)",
  "month-first": "Month first (12/25/2026)",
  "text-day-first": "Day first with written month (25 December 2026)",
  "text-month-first": "Month first with written month (December 25, 2026)",
  "numeric-ambiguous": "Ambiguous numeric date (05/03/2026)",
  "12h": "12-hour clock",
  "24h": "24-hour clock",
  plain: "am/pm",
  dotted: "a.m./p.m.",
  upper: "AM/PM",
  "dotted-upper": "A.M./P.M.",
  "en-dash": "En dash range",
  hyphen: "Hyphen range",
  to: "Range with “to”",
  "percent-symbol": "% sign",
  "percent-word": "percent",
  "percent-two-words": "per cent",
  spaced: "Spaced",
  unspaced: "Unspaced",
  "currency-symbol": "Currency symbol",
  "iso-code": "ISO currency code",
  spelled: "Spelled-out currency",
  "numeric-ordinal": "Numeric ordinal (1st)",
  "word-ordinal": "Written ordinal (first)",
  "count-figure": "In figures (3 days)",
  "count-word": "In words (three days)",
};

const GROUP_LABELS: Readonly<Record<string, string>> = {
  "numbers:separator-thousands": "Thousands separator",
  "numbers:separator-decimal": "Decimal separator",
  "numbers:date": "Date shape",
  "numbers:time": "Clock convention",
  "numbers:time-meridiem": "am/pm style",
  "numbers:range": "Range notation",
  "numbers:percent": "Percentage form",
  "numbers:percent-spacing": "Percentage spacing",
  "numbers:currency": "Currency presentation",
  "numbers:ordinal": "Ordinal form",
  "numbers:count-to-nine": "Periods of one to nine",
  "numbers:count-ten": "Periods of ten",
  "numbers:count-to-twelve": "Periods of eleven or twelve",
  "numbers:count-to-twenty": "Periods of thirteen to twenty",
};

function numberProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  switch (groupKey) {
    case "numbers:date":
      return datePatch(formId);
    case "numbers:separator-thousands":
      return formId === "none" || formId === "space" || formId === "comma"
        ? { path: ["typography", "thousandsSeparator"], value: formId }
        : null;
    case "numbers:separator-decimal":
      return formId === "dot" || formId === "comma"
        ? { path: ["typography", "decimalSeparator"], value: formId }
        : null;
    case "numbers:time":
      return formId === "12h" || formId === "24h"
        ? { path: ["language", "time", "format"], value: formId === "12h" ? "12" : "24" }
        : null;
    case "numbers:range": {
      const value =
        formId === "en-dash"
          ? "enDash"
          : formId === "hyphen"
            ? "hyphen"
            : formId === "to"
              ? "to"
              : null;
      return value === null ? null : { path: ["language", "numbers", "rangeStyle"], value };
    }
    case "numbers:percent-spacing":
      return formId === "spaced" || formId === "unspaced"
        ? {
            path: ["language", "numbers", "percentageSpacing"],
            value: formId === "spaced" ? "space" : "tight",
          }
        : null;
    case "numbers:currency":
      return formId === "currency-symbol" || formId === "iso-code"
        ? {
            path: ["language", "currency", "representation"],
            value: formId === "currency-symbol" ? "symbol" : "code",
          }
        : null;
    default:
      return null;
  }
}

/** The registered numbers family adapter. */
export const NUMBER_DATE_ADAPTER: VariantFamilyAdapter = {
  family: "numbers",
  scanner: NUMBER_DATE_SCANNER,
  profileExpectation: numbersExpectation,
  render,
  renderContext: numberRenderContext,
  exactRender: false,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => GROUP_LABELS[groupKey] ?? groupKey,
  profilePatch: numberProfilePatch,
};

function expectedFor(
  occurrence: VariantOccurrence,
  dominant: string,
  context?: VariantRenderContext,
): string | undefined {
  const rendered = render(occurrence, dominant, context);
  return "exact" in rendered ? rendered.text : undefined;
}

function messageFor(groupKey: string, ambiguous: boolean): string {
  switch (groupKey) {
    case DATE_GROUP:
      return ambiguous
        ? "This ambiguous date does not match the document's dominant date shape."
        : "This date's shape differs from the document's dominant date shape.";
    case "numbers:separator-thousands":
      return "This number's thousands separator differs from the document's dominant style.";
    case "numbers:separator-decimal":
      return "This number's decimal separator differs from the document's dominant style.";
    case "numbers:time":
      return "This time uses a different clock convention from the document's dominant style.";
    case "numbers:time-meridiem":
      return "This am/pm marker differs from the document's dominant style.";
    case "numbers:range":
      return "This range uses a different notation from the document's dominant style.";
    case "numbers:percent":
      return "This percentage form differs from the document's dominant form.";
    case "numbers:percent-spacing":
      return "This percentage spacing differs from the document's dominant spacing.";
    case "numbers:currency":
      return "This currency presentation differs from the document's dominant form.";
    case "numbers:ordinal":
      return "This ordinal form differs from the document's dominant form.";
    case "numbers:count-to-nine":
    case "numbers:count-ten":
    case "numbers:count-to-twelve":
    case "numbers:count-to-twenty":
      return "The document mostly writes periods like this the other way.";
    default:
      return "This number presentation differs from the document's dominant form.";
  }
}

function internalFindings(tally: VariantTally, policy: VariantRulePolicyView): Finding[] {
  const findings: Finding[] = [];
  const reported = new Set<string>();
  const context = numberRenderContext(tally.occurrences);
  tally.groups.forEach((group) => {
    if (group.family !== "numbers" || group.forms.length < 2) return;
    /*
     * With a single profile expectation the policy rule owns every off-profile
     * occurrence. Emitting an internal-inconsistency finding here would oppose
     * the policy and duplicate the range, so only silent / one_of groups emit
     * internal findings (reviewed-plan D5).
     */
    if (numbersExpectation(policy, group.groupKey).mode === "single") return;
    const minority = minorityOccurrences(group);
    const dominant = minority.dominant;
    if (dominant === null) return;
    if (group.groupKey === DATE_GROUP && dominant === "numeric-ambiguous") return;
    minority.occurrences.forEach((occurrence) => {
      const key = `${occurrence.documentStart}:${occurrence.documentEnd}`;
      if (reported.has(key)) return;
      reported.add(key);
      const ambiguous = group.groupKey === DATE_GROUP && occurrence.formId === "numeric-ambiguous";
      const expected = expectedFor(occurrence, dominant, context);
      findings.push(
        makeVariantFinding(occurrence, {
          ruleId: RULE_ID,
          category: CATEGORY,
          profilePath: PROFILE_PATH,
          classification: ambiguous ? "possible_inconsistency" : "internal_inconsistency",
          message: messageFor(group.groupKey, ambiguous),
          ...(expected === undefined ? {} : { expected }),
          correctionReason: ambiguous ? AMBIGUOUS_REASON : INTERNAL_REASON,
        }),
      );
    });
  });
  return findings;
}

/** Run the numbers and dates variant rule over one rule context. */
export function findNumberVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings: ResolvedNumbersVariants = resolveVariants(ruleContext.policy.profile).numbers;
  if (!settings.internalConsistency) return [];
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "numbers"));
  return internalFindings(tally, ruleContext.policy).sort(
    (left, right) => left.range.start - right.range.start,
  );
}
