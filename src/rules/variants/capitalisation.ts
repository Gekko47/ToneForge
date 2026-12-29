/**
 * S2 capitalisation consistency (Batch 24 / R:B2.4).
 *
 * Reports defined-term case drift, recurring single-token casing mixing,
 * acronym casing mixing and heading title-vs-sentence mixing per level.
 * Defined-term drift and acronym mixing are `internal_inconsistency`; recurring
 * terms are `possible_inconsistency` because a capitalised form may be a proper
 * noun. Output is capped at 200 groups ordered by occurrence count.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import { resolveVariants } from "../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter } from "./adapter";
import { capitalsExpectation, capitalsPatch, renderCapitals } from "./capitalisationForms";
import { ORDER_GROUP_PREFIX, PHRASE_GROUP_PREFIX } from "./capitalisationPhrases";
import {
  DEFINED_GROUP_PREFIX,
  RECURRING_GROUP_PREFIX,
  ACRONYM_GROUP_PREFIX,
  scanCapitalisationText,
  type CapitalisationEmit,
} from "./capitalisationText";
import {
  emitHeadingGroups,
  HEADING_GROUP_PREFIX,
  type FormattingParagraphView,
} from "./capitalisationHeadings";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import {
  collectVariantTally,
  scannersForFamily,
  type VariantGroupTally,
  type VariantTally,
} from "./tally";
import type { ProfilePatch, VariantOccurrence, VariantRuleContext, VariantScanner } from "./types";

const RULE_ID = "language/variantCapitalisation";
const CATEGORY = "language.variant.capitalisation";
const PROFILE_PATH = "variants.capitalisation.internalConsistency";
const DEFINED_REASON =
  "The defined term's capitalisation is a document convention; this check reports the difference without rewriting the term.";
const RECURRING_REASON =
  "A capitalised form may be a proper noun, so this is a suggestion to check, not an automatic correction.";
const ACRONYM_REASON =
  "Changing an acronym's capitalisation is the author's decision; this check reports the pattern only.";
const HEADING_REASON =
  "Heading capitalisation is a document convention; this check reports the mix without rewriting the heading.";

export const CAPITALISATION_GROUP_CAP = 200;

const FORM_LABELS: Readonly<Record<string, string>> = {
  title: "Title case",
  sentence: "Sentence case",
  lower: "lower case",
  upper: "UPPERCASE",
  mixed: "Mixed case",
  of: "With “of”",
  pair: "Without “of”",
};
const ORDER_REASON = "Only you know whether these are one term. Edit it in Word.";

function scanSingleNode(text: string, emit: CapitalisationEmit): void {
  const node: DocumentNode = {
    nodeId: "capitalisation-scan",
    type: "paragraph",
    text,
    sourcePath: "scan",
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
  };
  emitHeadingGroups([node], [], emit);
  scanCapitalisationText([node], emit);
}

/** The registered capitalisation scanner (document-aware). */
export const CAPITALISATION_SCANNER: VariantScanner = {
  family: "capitalisation",
  scan(text, emit) {
    scanSingleNode(text, (nodeIndex, groupKey, formId, start, end, options) => {
      if (nodeIndex === 0) emit(groupKey, formId, start, end, options);
    });
  },
  scanDocument(ruleContext, emit) {
    const paragraphs: readonly FormattingParagraphView[] =
      ruleContext.context.formatting?.paragraphs ?? [];
    emitHeadingGroups(ruleContext.examinedNodes, paragraphs, emit);
    scanCapitalisationText(ruleContext.examinedNodes, emit);
  },
};

function capitalisationProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  if (groupKey === undefined) return null;
  if (!groupKey.startsWith(HEADING_GROUP_PREFIX)) return capitalsPatch(formId, groupKey);
  if (formId === "sentence" || formId === "title" || formId === "upper") {
    return { path: ["language", "capitalisation", "headingCase"], value: formId };
  }
  return null;
}

/** The registered capitalisation family adapter. */
export const CAPITALISATION_ADAPTER: VariantFamilyAdapter = {
  family: "capitalisation",
  scanner: CAPITALISATION_SCANNER,
  profileExpectation: capitalsExpectation,
  render: ({ text, groupKey }, targetFormId) => {
    const written = renderCapitals(text, groupKey, targetFormId);
    const what =
      groupKey?.startsWith(ORDER_GROUP_PREFIX) === true ? "The wording" : "Capitalisation";
    return written === null
      ? { manual: `${what} of "${text}" is the author's decision; edit it in Word.` }
      : { text: written, exact: true };
  },
  exactRender: false,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => {
    if (groupKey.startsWith(DEFINED_GROUP_PREFIX)) return "Defined term capitalisation";
    if (groupKey.startsWith(RECURRING_GROUP_PREFIX)) return "Recurring term capitalisation";
    if (groupKey.startsWith(PHRASE_GROUP_PREFIX)) {
      return `Capitals in "${groupKey.slice(PHRASE_GROUP_PREFIX.length)}"`;
    }
    if (groupKey.startsWith(ORDER_GROUP_PREFIX)) {
      return `Wording of "${groupKey.slice(ORDER_GROUP_PREFIX.length)}"`;
    }
    if (groupKey.startsWith(ACRONYM_GROUP_PREFIX)) return "Acronym capitalisation";
    if (groupKey.startsWith(HEADING_GROUP_PREFIX)) return "Heading capitalisation";
    return "Capitalisation";
  },
  profilePatch: capitalisationProfilePatch,
};

interface CapitalisationPolicy {
  readonly properNouns: ReadonlySet<string>;
  readonly prohibited: ReadonlySet<string>;
  readonly headingCase: "sentence" | "title" | "upper" | undefined;
}

function caseSet(values: readonly string[] | undefined): ReadonlySet<string> {
  return new Set((values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean));
}

function policyFor(ruleContext: VariantRuleContext): CapitalisationPolicy {
  const capitalisation = ruleContext.policy.profile.language?.capitalisation;
  return {
    properNouns: caseSet(capitalisation?.properNouns),
    prohibited: caseSet(capitalisation?.prohibitedCapitalised),
    headingCase: capitalisation?.headingCase,
  };
}

function sortedByOffset(occurrences: readonly VariantOccurrence[]): VariantOccurrence[] {
  return [...occurrences].sort(
    (left, right) =>
      left.documentStart - right.documentStart || left.documentEnd - right.documentEnd,
  );
}

function definedFindings(group: VariantGroupTally): Finding[] {
  const occurrences = sortedByOffset(group.occurrences);
  const baseline = occurrences[0];
  if (baseline === undefined) return [];
  const findings: Finding[] = [];
  occurrences.slice(1).forEach((occurrence) => {
    if (occurrence.text === baseline.text) return;
    const canonical = baseline.text.toLowerCase().replace(/\s+/gu, " ");
    const actual = occurrence.text.toLowerCase().replace(/\s+/gu, " ");
    if (canonical !== actual) return;
    findings.push(
      makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: PROFILE_PATH,
        classification: "internal_inconsistency",
        message: `"${occurrence.text}" uses different capitalisation from the defined term "${baseline.text}".`,
        expected: baseline.text,
        correctionReason: DEFINED_REASON,
      }),
    );
  });
  return findings;
}

function formCount(group: VariantGroupTally, formId: string): number {
  return group.forms.find((form) => form.formId === formId)?.count ?? 0;
}

function recurringFindings(
  group: VariantGroupTally,
  key: string,
  policy: CapitalisationPolicy,
): Finding[] {
  if (policy.properNouns.has(key) || policy.prohibited.has(key)) return [];
  if (formCount(group, "title") < 2 || formCount(group, "lower") < 2) return [];
  const minority = minorityOccurrences(group);
  const targets = minority.dominant === null ? group.occurrences : minority.occurrences;
  return targets.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "possible_inconsistency",
      message: `"${occurrence.text}" is capitalised differently from other uses of "${key}" in the document.`,
      correctionReason: RECURRING_REASON,
    }),
  );
}

function phraseFindings(
  group: VariantGroupTally,
  key: string,
  policy: CapitalisationPolicy,
): Finding[] {
  if (policy.properNouns.has(key) || policy.prohibited.has(key)) return [];
  return minorityOccurrences(group).occurrences.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "possible_inconsistency",
      message: `"${occurrence.text}" is mostly written with different capitals.`,
      correctionReason: RECURRING_REASON,
    }),
  );
}

/** The less used order is asked about; where neither leads, the one that came second. */
function orderFindings(
  group: VariantGroupTally,
  key: string,
  policy: CapitalisationPolicy,
): Finding[] {
  if (policy.properNouns.has(key) || policy.prohibited.has(key)) return [];
  const occurrences = sortedByOffset(group.occurrences);
  const usual = minorityOccurrences(group).dominant ?? occurrences[0]?.formId;
  const other = occurrences.find((occurrence) => occurrence.formId === usual);
  if (other === undefined) return [];
  return occurrences
    .filter((occurrence) => occurrence.formId !== usual)
    .map((occurrence) =>
      makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: PROFILE_PATH,
        classification: "possible_inconsistency",
        message: `“${occurrence.text}” and “${other.text}” both appear. Is one wording meant for both?`,
        correctionReason: ORDER_REASON,
      }),
    );
}

function acronymFindings(
  group: VariantGroupTally,
  key: string,
  policy: CapitalisationPolicy,
): Finding[] {
  if (policy.properNouns.has(key) || policy.prohibited.has(key)) return [];
  const upper = formCount(group, "upper");
  const other = formCount(group, "title") + formCount(group, "lower");
  if (upper < 1 || other < 1) return [];
  const minority = minorityOccurrences(group);
  const targets =
    minority.dominant === null
      ? group.occurrences.filter((occurrence) => occurrence.formId !== "upper")
      : minority.occurrences;
  const referenceForm = minority.dominant ?? "upper";
  const reference =
    group.occurrences.find((occurrence) => occurrence.formId === referenceForm)?.text ??
    key.toUpperCase();
  return targets.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "internal_inconsistency",
      message: `"${occurrence.text}" is cased differently from the acronym "${reference}" used elsewhere.`,
      expected: reference,
      correctionReason: ACRONYM_REASON,
    }),
  );
}

function headingFindings(group: VariantGroupTally, policy: CapitalisationPolicy): Finding[] {
  if (policy.headingCase !== undefined) return [];
  const occurrences = sortedByOffset(group.occurrences);
  const baseline = occurrences[0];
  if (baseline === undefined) return [];
  const baselineLabel = FORM_LABELS[baseline.formId] ?? baseline.formId;
  return occurrences
    .slice(1)
    .filter((occurrence) => occurrence.formId !== baseline.formId)
    .map((occurrence) => {
      const label = FORM_LABELS[occurrence.formId] ?? occurrence.formId;
      return makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: PROFILE_PATH,
        classification: "internal_inconsistency",
        message: `This heading is written in ${label} while the first heading at this level is written in ${baselineLabel}.`,
        correctionReason: HEADING_REASON,
      });
    });
}

function findingsForGroup(group: VariantGroupTally, policy: CapitalisationPolicy): Finding[] {
  const key = group.groupKey;
  if (key.startsWith(DEFINED_GROUP_PREFIX)) return definedFindings(group);
  if (key.startsWith(RECURRING_GROUP_PREFIX)) {
    return recurringFindings(group, key.slice(RECURRING_GROUP_PREFIX.length), policy);
  }
  if (key.startsWith(PHRASE_GROUP_PREFIX)) {
    return phraseFindings(group, key.slice(PHRASE_GROUP_PREFIX.length), policy);
  }
  if (key.startsWith(ORDER_GROUP_PREFIX)) {
    return orderFindings(group, key.slice(ORDER_GROUP_PREFIX.length), policy);
  }
  if (key.startsWith(ACRONYM_GROUP_PREFIX)) {
    return acronymFindings(group, key.slice(ACRONYM_GROUP_PREFIX.length), policy);
  }
  if (key.startsWith(HEADING_GROUP_PREFIX)) return headingFindings(group, policy);
  return [];
}

function firstOffset(group: VariantGroupTally): number {
  return group.occurrences.reduce(
    (first, occurrence) => Math.min(first, occurrence.documentStart),
    Number.POSITIVE_INFINITY,
  );
}

function cappedGroups(tally: VariantTally): VariantGroupTally[] {
  return tally.groups
    .filter((group) => group.family === "capitalisation" && group.occurrences.length > 0)
    .sort(
      (left, right) =>
        right.occurrences.length - left.occurrences.length ||
        firstOffset(left) - firstOffset(right) ||
        left.groupKey.localeCompare(right.groupKey),
    )
    .slice(0, CAPITALISATION_GROUP_CAP);
}

function buildFindings(tally: VariantTally, ruleContext: VariantRuleContext): Finding[] {
  const policy = policyFor(ruleContext);
  return cappedGroups(tally)
    .flatMap((group) => findingsForGroup(group, policy))
    .sort(
      (left, right) =>
        left.range.start - right.range.start ||
        left.range.end - right.range.end ||
        left.message.localeCompare(right.message),
    );
}

/** Run the capitalisation consistency rule over one rule context. */
export function findCapitalisationVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings = resolveVariants(ruleContext.policy.profile).capitalisation;
  if (!settings.internalConsistency) return [];
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "capitalisation"));
  return buildFindings(tally, ruleContext);
}
