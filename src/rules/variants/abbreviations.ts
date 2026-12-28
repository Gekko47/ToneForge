/**
 * S3 abbreviation consistency (Batch 25 / R:B2.5).
 *
 * Reports one abbreviation expanded two ways, one defined expansion abbreviated
 * two ways, and later defined-term forms that differ only by
 * hyphenation. Competing definitions are `internal_inconsistency`
 * and later form drift is `possible_inconsistency`. First-use and
 * preferred-expansion findings stay with `language/abbreviations`, and wider
 * concept drift stays with C1.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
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
import {
  abbreviationNumberLabel,
  NUMBER_APART,
  NUMBER_JOINED,
  renderAbbreviationNumber,
  scanAbbreviationNumbers,
} from "./abbreviationNumbers";
import { collectAbbreviationDrift } from "./abbreviationDrift";
import {
  ABBREVIATION_LONG_PREFIX,
  LONG_FORM,
  longFormLabel,
  renderLongForm,
  scanLongForms,
  SHORT_FORM,
} from "./abbreviationLongForms";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import { excludedFromConsistency } from "../protection";
import { collectVariantTally, scannersForFamily, type VariantGroupTally } from "./tally";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRuleContext,
  VariantScanner,
} from "./types";

const RULE_ID = "language/variantAbbreviations";
const CATEGORY = "language.variant.abbreviation";
const PROFILE_PATH = "variants.abbreviations.internalConsistency";

const EXPANSION_REASON =
  "Two definitions expand the same abbreviation differently; the author chooses which definition to keep.";
const DOTS_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const SHORT_REASON =
  "The same defined term is abbreviated two ways; the author chooses which abbreviation to use.";
const LONG_REASON = "The long form may be wanted here; the author chooses which to keep.";
const DRIFT_REASON =
  "The later hyphen may be intended; this check reports it without rewriting it.";

const FORM_LABELS: Readonly<Record<string, string>> = {
  [DEFINED_FORM_ID]: "Defined form",
  dotted: "With dots",
  undotted: "Without dots",
  hyphenation: "Hyphenation form",
  [NUMBER_APART]: "With a space",
  [NUMBER_JOINED]: "Without a space",
  [SHORT_FORM]: "Short form",
  [LONG_FORM]: "Long form",
};

function scanNodes(nodes: readonly DocumentNode[], emit: AbbreviationEmit): void {
  nodes.forEach((node, nodeIndex) => {
    if (excludedFromConsistency(node)) return;
    scanAbbreviationDots(node.text ?? "", (groupKey, formId, start, end) => {
      emit(nodeIndex, groupKey, formId, start, end);
    });
  });
  scanAbbreviationNumbers(nodes, emit);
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
  scanLongForms(nodes, definitions, emit);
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

/** Only the Latin pairs have a setting: "e.g." says nothing of "U.K.". */
const LATIN_DOTS = new Set([`${ABBREVIATION_DOTS_PREFIX}eg`, `${ABBREVIATION_DOTS_PREFIX}ie`]);

function abbreviationExpectation(
  policy: ResolvedPolicy,
  groupKey?: string,
): VariantProfileExpectation {
  const settings = policy.profile.language?.abbreviations;
  if (groupKey === undefined || settings === undefined) return { mode: "silent" };
  if (LATIN_DOTS.has(groupKey) && settings.punctuation !== undefined) {
    return { mode: "single", formId: settings.punctuation };
  }
  if (!groupKey.startsWith(ABBREVIATION_EXPANSION_PREFIX)) return { mode: "silent" };
  const expansion = settings.approved?.[groupKey.slice(ABBREVIATION_EXPANSION_PREFIX.length)];
  return expansion === undefined ? { mode: "silent" } : { mode: "single", formId: expansion };
}

function abbreviationProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  if (groupKey === undefined) return null;
  if (LATIN_DOTS.has(groupKey)) {
    return { path: ["language", "abbreviations", "punctuation"], value: formId };
  }
  if (!groupKey.startsWith(ABBREVIATION_EXPANSION_PREFIX)) return null;
  const short = groupKey.slice(ABBREVIATION_EXPANSION_PREFIX.length);
  return { path: ["language", "abbreviations", "approved", short], value: formId };
}

/** The registered abbreviation family adapter. */
export const ABBREVIATIONS_ADAPTER: VariantFamilyAdapter = {
  family: "abbreviations",
  scanner: ABBREVIATIONS_SCANNER,
  profileExpectation: abbreviationExpectation,
  render: (occurrence, targetFormId) => {
    const { text, groupKey } = occurrence;
    const swapped =
      renderAbbreviationDots(text, groupKey, targetFormId) ??
      renderAbbreviationNumber(text, groupKey, targetFormId) ??
      renderLongForm(text, groupKey, targetFormId);
    return swapped === null
      ? { manual: `The form of "${occurrence.text}" is the author's decision; edit it in Word.` }
      : { text: swapped, exact: true };
  },
  exactRender: false,
  profilePatch: abbreviationProfilePatch,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => {
    if (groupKey.startsWith(ABBREVIATION_EXPANSION_PREFIX)) return "Abbreviation expansions";
    if (groupKey.startsWith(ABBREVIATION_SHORT_PREFIX)) return "Abbreviations for a defined term";
    if (groupKey.startsWith(ABBREVIATION_DRIFT_PREFIX)) return "Defined-term forms";
    return (
      abbreviationDotsLabel(groupKey) ??
      abbreviationNumberLabel(groupKey) ??
      longFormLabel(groupKey) ??
      "Abbreviations"
    );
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
        message: `"${occurrence.text}" differs from the defined term "${baseline.text}" only by hyphenation.`,
        evidence: `Defined form: "${baseline.text}"; later form: "${occurrence.text}".`,
        correctionReason: DRIFT_REASON,
      }),
    );
}

function longFindings(group: VariantGroupTally, short: string): Finding[] {
  return orderedOccurrences(group)
    .filter(({ formId }) => formId === LONG_FORM)
    .map((occurrence) =>
      makeVariantFinding(occurrence, {
        ruleId: RULE_ID,
        category: CATEGORY,
        profilePath: PROFILE_PATH,
        classification: "possible_inconsistency",
        message: `"${occurrence.text}" is written in full, though "${short}" was given for it earlier.`,
        evidence: `The short form "${short}" is used elsewhere after it was defined.`,
        correctionReason: LONG_REASON,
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
  if (key.startsWith(ABBREVIATION_LONG_PREFIX)) {
    return longFindings(group, key.slice(ABBREVIATION_LONG_PREFIX.length));
  }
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
