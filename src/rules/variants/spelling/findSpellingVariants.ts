/**
 * S1 spelling and hyphenation/compound variants (Batch 27 / R:B2.2, S1b).
 *
 * One closed lexicon map built at load: suffix stems × endings plus the closed
 * compound and irregular pair lists. Internal consistency reports a minority
 * spelling against the document's dominant form; explicit
 * `variants.spelling.preferred` and, when `enforceLocale` is true, the limited
 * locale rules report policy violations. Nothing is auto-corrected by the rule:
 * group decisions may carry exact proposals, rule findings are report-only.
 */
import type { Finding } from "../../../core/domain/Finding";
import {
  SPELLING_PREFERENCE_FAMILIES,
  resolveVariants,
  type SpellingFamily,
} from "../../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter } from "../adapter";
import { makeVariantFinding, minorityOccurrences } from "../findingWriter";
import { variantSafeBatchKey } from "../groupSummary";
import { collectVariantTally, scannersForFamily, type VariantGroupTally } from "../tally";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRuleContext,
  VariantRulePolicyView,
  VariantScanner,
} from "../types";
import { COMPOUND_PAIRS } from "./compounds";
import {
  applySpellingCase,
  buildSpellingMap,
  SPELLING_FAMILY_NAMES,
  SPELLING_FORM_LABELS,
  spellingFamilyOfGroupKey,
  type SpellingMapEntry,
  type SpellingStem,
} from "./families";
import { IRREGULAR_PAIRS } from "./irregularPairs";
import { ISE_STEMS } from "./stemsIse";
import { AEOE_STEMS, ENCE_STEMS, LL_STEMS, OGUE_STEMS, RE_STEMS, YSE_STEMS } from "./stemsOther";
import { OUR_STEMS } from "./stemsOur";
import { TRADE_PAIRS, describesNoun, tradeLabel } from "./tradePairs";

const RULE_ID = "language/variantSpelling";
const CATEGORY = "language.variant.spelling";
const INTERNAL_PROFILE_PATH = "variants.spelling.internalConsistency";
const INTERNAL_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const POLICY_REASON =
  "Spelling preferences are report-only; edit the word in Word if you want the preferred form.";

const STEMS_BY_FAMILY: Readonly<Record<SpellingFamily, readonly SpellingStem[]>> = {
  our: OUR_STEMS,
  re: RE_STEMS,
  ise: ISE_STEMS,
  yse: YSE_STEMS,
  ll: LL_STEMS,
  ogue: OGUE_STEMS,
  ence: ENCE_STEMS,
  aeoe: AEOE_STEMS,
  compound: [],
};

/** The one closed surface map, built at module load. */
export const SPELLING_SURFACES: ReadonlyMap<string, SpellingMapEntry> = buildSpellingMap(
  STEMS_BY_FAMILY,
  COMPOUND_PAIRS,
  IRREGULAR_PAIRS,
  TRADE_PAIRS,
);

const WORD_PATTERN = /[A-Za-z]+(?:-[A-Za-z]+)*/g;
const GAP_PATTERN = /^[ \t\u00a0\u202f]+$/u;

function tokensOf(text: string) {
  return [...text.matchAll(WORD_PATTERN)].map((match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

/** "Two analyses" is a plural in every English, and is far commoner than "she analyses". */
const PLURAL_NOUN = /^(?:anal|catal|paral|hydrol|dial)yses$/iu;

/** Emit each single token and each known two-word compound phrase. */
function scanSpellingText(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  const tokens = tokensOf(text);
  const consumed = new Set<number>();
  tokens.forEach((token, index) => {
    if (consumed.has(index) || PLURAL_NOUN.test(token.text)) return;
    const single = SPELLING_SURFACES.get(token.text.toLowerCase());
    if (single !== undefined) {
      if (describesNoun(token.text, text.slice(token.end, token.end + 40)))
        emit(single.groupKey, single.formId, token.start, token.end);
      return;
    }
    const next = tokens[index + 1];
    if (next === undefined || next.start <= token.end) return;
    if (!GAP_PATTERN.test(text.slice(token.end, next.start))) return;
    const phrase = `${token.text.toLowerCase()} ${next.text.toLowerCase()}`;
    const combined = SPELLING_SURFACES.get(phrase);
    if (!combined || !describesNoun(phrase, text.slice(next.end, next.end + 40))) return;
    emit(combined.groupKey, combined.formId, token.start, next.end);
    consumed.add(index + 1);
  });
}

/** The registered spelling scanner. */
export const SPELLING_SCANNER: VariantScanner = {
  family: "spelling",
  scan(text, emit) {
    scanSpellingText(text, emit);
  },
};

interface SideExpectation {
  readonly side: "a" | "b";
  readonly profilePath: string;
}

const BRITISH_POLICY_FAMILIES: ReadonlySet<string> = new Set(["our", "re", "yse", "ll", "ogue"]);
const BRITISH_LOCALES: ReadonlySet<string> = new Set(["en-GB", "en-AU", "en-NZ", "en-IE"]);

function isPreferenceFamily(family: string): family is SpellingFamily {
  return (SPELLING_PREFERENCE_FAMILIES as readonly string[]).includes(family);
}

function expectedSideFor(policy: VariantRulePolicyView, groupKey: string): SideExpectation | null {
  const spelling = resolveVariants(policy.profile).spelling;
  const family = spellingFamilyOfGroupKey(groupKey);
  if (!isPreferenceFamily(family)) return null;
  const preferred = spelling.preferred[family];
  if (preferred !== undefined) {
    return { side: preferred, profilePath: `variants.spelling.preferred.${family}` };
  }
  if (!spelling.enforceLocale) return null;
  const locale = policy.profile.language?.locale;
  if (locale === undefined) return null;
  if (family === "ise" && locale === "en-US") {
    return { side: "b", profilePath: "variants.spelling.enforceLocale" };
  }
  if (BRITISH_POLICY_FAMILIES.has(family) && BRITISH_LOCALES.has(locale)) {
    return { side: "a", profilePath: "variants.spelling.enforceLocale" };
  }
  return null;
}

function profileExpectation(
  policy: VariantRulePolicyView,
  groupKey?: string,
): VariantProfileExpectation {
  if (policy.profileFree === true) return { mode: "silent" };
  if (groupKey === undefined) return { mode: "silent" };
  const expected = expectedSideFor(policy, groupKey);
  return expected === null ? { mode: "silent" } : { mode: "single", formId: expected.side };
}

function render(occurrence: VariantOccurrence, targetFormId: string) {
  const entry = SPELLING_SURFACES.get(occurrence.text.toLowerCase());
  if (entry === undefined)
    return { manual: "The spelling was not recognised in the closed lexicon." };
  if (targetFormId !== "a" && targetFormId !== "b") {
    return { manual: "That spelling form cannot be rendered from this occurrence." };
  }
  if (targetFormId === entry.formId) return { text: occurrence.text, exact: true as const };
  return { text: applySpellingCase(occurrence.text, entry.counterpart), exact: true as const };
}

function spellingProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  if (formId !== "a" && formId !== "b") return null;
  if (groupKey === undefined) return null;
  const family = spellingFamilyOfGroupKey(groupKey);
  if (!isPreferenceFamily(family)) return null;
  return { path: ["variants", "spelling", "preferred", family], value: formId };
}

/** The registered spelling and hyphenation/compound family adapter. */
export const SPELLING_ADAPTER: VariantFamilyAdapter = {
  family: "spelling",
  scanner: SPELLING_SCANNER,
  profileExpectation,
  render,
  exactRender: true,
  formLabel: (formId, groupKey) => {
    const family = groupKey === undefined ? "" : spellingFamilyOfGroupKey(groupKey);
    const labels = SPELLING_FORM_LABELS[family];
    if (labels !== undefined) return formId === "a" ? labels.a : labels.b;
    return tradeLabel(formId, groupKey) ?? (formId === "a" ? "First spelling" : "Second spelling");
  },
  groupLabel: (groupKey) => {
    const family = spellingFamilyOfGroupKey(groupKey);
    const key = groupKey.split(":")[2] ?? "";
    const name = SPELLING_FAMILY_NAMES[family] ?? family;
    return key.length === 0 ? `Spelling (${name})` : `Spelling (${name}): ${key}`;
  },
  configuredExceptions: (policy) => resolveVariants(policy.profile).spelling.exceptions,
  profilePatch: spellingProfilePatch,
};

function expectedTextFor(occurrence: VariantOccurrence): string | undefined {
  const entry = SPELLING_SURFACES.get(occurrence.text.toLowerCase());
  if (entry === undefined) return undefined;
  return applySpellingCase(occurrence.text, entry.counterpart);
}

function internalFindings(group: VariantGroupTally): Finding[] {
  if (group.forms.length < 2) return [];
  const { occurrences, dominant } = minorityOccurrences(group);
  if (dominant === null) return [];
  return occurrences.map((occurrence) => {
    const expected = expectedTextFor(occurrence);
    const safeBatchKey = variantSafeBatchKey({
      family: "spelling",
      groupKey: group.groupKey,
      targetFormId: dominant,
      classification: "internal_inconsistency",
      rendersExactly: expected !== undefined,
    });
    return makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: INTERNAL_PROFILE_PATH,
      classification: "internal_inconsistency",
      message:
        expected === undefined
          ? "This spelling differs from the document's dominant form."
          : `This spelling ("${occurrence.text}") differs from the document's dominant form ("${expected}").`,
      ...(expected === undefined ? {} : { expected }),
      ...(safeBatchKey === undefined ? {} : { safeBatchKey }),
      correctionReason: INTERNAL_REASON,
    });
  });
}

function policyFindings(group: VariantGroupTally, expected: SideExpectation): Finding[] {
  return group.occurrences
    .filter((occurrence) => occurrence.exempt === undefined && occurrence.formId !== expected.side)
    .map((occurrence) => {
      const expectedText = expectedTextFor(occurrence);
      const safeBatchKey = variantSafeBatchKey({
        family: "spelling",
        groupKey: group.groupKey,
        targetFormId: expected.side,
        classification: "policy_violation",
        rendersExactly: expectedText !== undefined,
      });
      return makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: expected.profilePath,
        classification: "policy_violation",
        message:
          expectedText === undefined
            ? "This spelling does not match your profile's preferred spelling."
            : `This spelling ("${occurrence.text}") does not match your profile's preferred spelling ("${expectedText}").`,
        ...(expectedText === undefined ? {} : { expected: expectedText }),
        ...(safeBatchKey === undefined ? {} : { safeBatchKey }),
        correctionReason: POLICY_REASON,
      });
    });
}

/** Run the spelling and hyphenation/compound rule over one rule context. */
export function findSpellingVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings = resolveVariants(ruleContext.policy.profile).spelling;
  const hasPolicy = settings.enforceLocale || Object.keys(settings.preferred).length > 0;
  if (!settings.internalConsistency && !hasPolicy) return [];
  const tally = collectVariantTally(
    ruleContext,
    scannersForFamily(scanners, "spelling"),
    settings.exceptions.length === 0 ? {} : { exceptions: { spelling: settings.exceptions } },
  );
  const findings: Finding[] = [];
  tally.groups.forEach((group) => {
    if (group.family !== "spelling") return;
    const expected = expectedSideFor(ruleContext.policy, group.groupKey);
    if (expected !== null) {
      findings.push(...policyFindings(group, expected));
      return;
    }
    if (!settings.internalConsistency) return;
    findings.push(...internalFindings(group));
  });
  return findings.sort(
    (left, right) =>
      left.range.start - right.range.start ||
      left.range.end - right.range.end ||
      left.message.localeCompare(right.message),
  );
}
