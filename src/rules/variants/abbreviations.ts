/**
 * S3 abbreviation consistency (Batch 25 / R:B2.5).
 *
 * Reports one abbreviation expanded two ways, one defined expansion abbreviated
 * two ways, and later defined-term forms that differ only by number,
 * hyphenation or possessive. Competing definitions are `internal_inconsistency`
 * and later form drift is `possible_inconsistency`. First-use and
 * preferred-expansion findings stay with `language/abbreviations`, and wider
 * concept drift stays with C1.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import { resolveVariants } from "../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter } from "./adapter";
import {
  ABBREVIATION_DRIFT_PREFIX,
  ABBREVIATION_EXPANSION_PREFIX,
  ABBREVIATION_SHORT_PREFIX,
  DEFINED_FORM_ID,
  collectAbbreviationDefinitions,
  type AbbreviationEmit,
} from "./abbreviationDefinitions";
import { normaliseExpansion } from "./abbreviationLexicon";
import {
  ABBREVIATION_DOTS_PREFIX,
  abbreviationDotsLabel,
  renderAbbreviationDots,
  scanAbbreviationDots,
} from "./abbreviationDots";
import { collectAbbreviationDrift } from "./abbreviationDrift";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import { excludedFromConsistency } from "../protection";
import { collectVariantTally, scannersForFamily, type VariantGroupTally } from "./tally";
import type { VariantOccurrence, VariantRuleContext, VariantScanner } from "./types";

const RULE_ID = "language/variantAbbreviations";
const CATEGORY = "language.variant.abbreviation";
const PROFILE_PATH = "variants.abbreviations.internalConsistency";

const EXPANSION_REASON =
  "Two definitions expand the same abbreviation differently; the author chooses which definition to keep.";
const DOTS_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const SHORT_REASON =
  "The same defined term is abbreviated two ways; the author chooses which abbreviation to use.";
const DRIFT_REASON =
  "The later form may be an intentional plural, hyphenation or possessive; this check reports the drift without rewriting it.";

const FORM_LABELS: Readonly<Record<string, string>> = {
  [DEFINED_FORM_ID]: "Defined form",
  dotted: "With dots",
  undotted: "Without dots",
  number: "Singular/plural form",
  hyphenation: "Hyphenation form",
  possessive: "Possessive form",
  "hyphenation+number": "Hyphenation and number form",
  "hyphenation+possessive": "Hyphenation and possessive form",
  "number+possessive": "Singular/plural and possessive form",
  "hyphenation+number+possessive": "Hyphenation, number and possessive form",
};

const KIND_LABELS: Readonly<Record<string, string>> = {
  number: "singular/plural number",
  hyphenation: "hyphenation",
  possessive: "possessive form",
};

function scanNodes(nodes: readonly DocumentNode[], emit: AbbreviationEmit): void {
  nodes.forEach((node, nodeIndex) => {
    if (excludedFromConsistency(node)) return;
    scanAbbreviationDots(node.text ?? "", (groupKey, formId, start, end) => {
      emit(nodeIndex, groupKey, formId, start, end);
    });
  });
  const definitions = collectAbbreviationDefinitions(nodes);
  definitions.forEach((definition) => {
    emit(
      definition.nodeIndex,
      `${ABBREVIATION_EXPANSION_PREFIX}${definition.abbreviationKey}`,
      definition.expansion,
      definition.siteStart,
      definition.siteEnd,
    );
    emit(
      definition.nodeIndex,
      `${ABBREVIATION_SHORT_PREFIX}${definition.expansionKey}`,
      definition.abbreviation,
      definition.siteStart,
      definition.siteEnd,
    );
    emit(
      definition.nodeIndex,
      `${ABBREVIATION_DRIFT_PREFIX}${definition.expansionKey}`,
      DEFINED_FORM_ID,
      definition.expansionStart,
      definition.expansionEnd,
    );
  });
  if (definitions.length === 0) return;
  collectAbbreviationDrift(nodes, definitions).forEach((hit) => {
    emit(hit.nodeIndex, hit.groupKey, hit.formId, hit.start, hit.end);
  });
}

/** The registered abbreviation scanner (document-aware for definitions). */
export const ABBREVIATIONS_SCANNER: VariantScanner = {
  family: "abbreviations",
  scan(text, emit) {
    const node: DocumentNode = {
      nodeId: "abbreviation-scan",
      type: "paragraph",
      text,
      sourcePath: "scan",
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    };
    scanNodes([node], (nodeIndex, groupKey, formId, start, end) => {
      if (nodeIndex === 0) emit(groupKey, formId, start, end);
    });
  },
  scanDocument(ruleContext, emit) {
    scanNodes(ruleContext.examinedNodes, emit);
  },
};

/** The registered abbreviation family adapter. */
export const ABBREVIATIONS_ADAPTER: VariantFamilyAdapter = {
  family: "abbreviations",
  scanner: ABBREVIATIONS_SCANNER,
  profileExpectation: () => ({ mode: "silent" }),
  render: (occurrence, targetFormId) => {
    const swapped = renderAbbreviationDots(occurrence.text, occurrence.groupKey, targetFormId);
    return swapped === null
      ? { manual: `The form of "${occurrence.text}" is the author's decision; edit it in Word.` }
      : { text: swapped, exact: true };
  },
  exactRender: false,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => {
    if (groupKey.startsWith(ABBREVIATION_EXPANSION_PREFIX)) return "Abbreviation expansions";
    if (groupKey.startsWith(ABBREVIATION_SHORT_PREFIX)) return "Abbreviations for a defined term";
    if (groupKey.startsWith(ABBREVIATION_DRIFT_PREFIX)) return "Defined-term forms";
    return abbreviationDotsLabel(groupKey) ?? "Abbreviations";
  },
};

function orderedOccurrences(group: VariantGroupTally): VariantOccurrence[] {
  return group.occurrences
    .filter((occurrence) => occurrence.exempt === undefined)
    .slice()
    .sort(
      (left, right) =>
        left.documentStart - right.documentStart || left.documentEnd - right.documentEnd,
    );
}

function definitionEvidence(occurrences: readonly VariantOccurrence[]): string {
  const sites = [...new Set(occurrences.map((occurrence) => `"${occurrence.text}"`))];
  return `Definition sites: ${sites.join("; ")}.`;
}

function expansionFindings(group: VariantGroupTally, abbreviationKey: string): Finding[] {
  const occurrences = orderedOccurrences(group);
  const baseline = occurrences[0];
  if (baseline === undefined) return [];
  const baselineKey = normaliseExpansion(baseline.formId);
  const conflicting = occurrences
    .slice(1)
    .filter((occurrence) => normaliseExpansion(occurrence.formId) !== baselineKey);
  if (conflicting.length === 0) return [];
  const evidence = definitionEvidence(occurrences);
  return conflicting.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "internal_inconsistency",
      message: `The abbreviation "${abbreviationKey}" is expanded differently here ("${occurrence.text}") than in its earlier definition ("${baseline.text}").`,
      evidence,
      correctionReason: EXPANSION_REASON,
    }),
  );
}

function shortFindings(group: VariantGroupTally): Finding[] {
  const occurrences = orderedOccurrences(group);
  const baseline = occurrences[0];
  if (baseline === undefined) return [];
  const conflicting = occurrences
    .slice(1)
    .filter((occurrence) => occurrence.formId !== baseline.formId);
  if (conflicting.length === 0) return [];
  const evidence = definitionEvidence(occurrences);
  return conflicting.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "internal_inconsistency",
      message: `The same defined term is abbreviated differently here ("${occurrence.text}") than in its earlier definition ("${baseline.text}").`,
      evidence,
      correctionReason: SHORT_REASON,
    }),
  );
}

function describeKinds(formId: string): string {
  const labels = formId.split("+").map((kind) => KIND_LABELS[kind] ?? kind);
  if (labels.length <= 1) return labels[0] ?? formId;
  const last = labels[labels.length - 1] ?? formId;
  return `${labels.slice(0, -1).join(", ")} and ${last}`;
}

function driftFindings(group: VariantGroupTally): Finding[] {
  const occurrences = orderedOccurrences(group);
  const baseline = occurrences.find((occurrence) => occurrence.formId === DEFINED_FORM_ID);
  if (baseline === undefined) return [];
  return occurrences
    .filter((occurrence) => occurrence.formId !== DEFINED_FORM_ID)
    .map((occurrence) =>
      makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: PROFILE_PATH,
        classification: "possible_inconsistency",
        message: `"${occurrence.text}" differs from the defined term "${baseline.text}" only by ${describeKinds(occurrence.formId)}.`,
        evidence: `Defined form: "${baseline.text}"; later form: "${occurrence.text}".`,
        correctionReason: DRIFT_REASON,
      }),
    );
}

function dotsFindings(group: VariantGroupTally): Finding[] {
  const { dominant, occurrences } = minorityOccurrences(group);
  if (dominant === null) return [];
  return occurrences.map((occurrence) => {
    const expected = renderAbbreviationDots(occurrence.text, group.groupKey, dominant);
    return makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: PROFILE_PATH,
      classification: "internal_inconsistency",
      message: `"${occurrence.text}" is written differently from the rest of the document.`,
      ...(expected === null ? {} : { expected }),
      correctionReason: DOTS_REASON,
    });
  });
}

function findingsForGroup(group: VariantGroupTally): Finding[] {
  const key = group.groupKey;
  if (key.startsWith(ABBREVIATION_DOTS_PREFIX)) return dotsFindings(group);
  if (key.startsWith(ABBREVIATION_EXPANSION_PREFIX)) {
    return expansionFindings(group, key.slice(ABBREVIATION_EXPANSION_PREFIX.length));
  }
  if (key.startsWith(ABBREVIATION_SHORT_PREFIX)) return shortFindings(group);
  if (key.startsWith(ABBREVIATION_DRIFT_PREFIX)) return driftFindings(group);
  return [];
}

/** Run the abbreviation consistency rule over one rule context. */
export function findAbbreviationVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings = resolveVariants(ruleContext.policy.profile).abbreviations;
  if (!settings.internalConsistency) return [];
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "abbreviations"));
  return tally.groups
    .filter((group) => group.family === "abbreviations")
    .flatMap((group) => findingsForGroup(group))
    .sort(
      (left, right) =>
        left.range.start - right.range.start ||
        left.range.end - right.range.end ||
        left.message.localeCompare(right.message),
    );
}
