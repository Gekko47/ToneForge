/**
 * S8 citation and reference presentation consistency (Batch 29 / R:B2.10).
 *
 * Pattern families only: author-date variants and year placement, numeric
 * markers, `et al.` punctuation, figure/table/section labels and DOI/URL
 * presentation. Internal mixing is report-only `internal_inconsistency`; policy
 * compliance (`policy_violation`) applies only when `variants.citation.style`
 * is configured to author-date, numeric or footnote. No bibliography validation
 * or reference-list entry parsing exists: those need a structured reference
 * scope the snapshot does not carry, and are recorded as excluded coverage.
 */
import type { Finding } from "../../core/domain/Finding";
import { resolveVariants, type CitationStyle } from "../../core/domain/StyleProfileVariants";
import { CITATION_GROUP, CITATION_SCANNER } from "./citationScanner";
export { CITATION_GROUP, CITATION_SCANNER } from "./citationScanner";
import { legalFormLabel, legalGroupName, legalGroupNoun, renderLegalLabel } from "./legalLabels";
import type { VariantFamilyAdapter } from "./adapter";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import {
  collectVariantTally,
  scannersForFamily,
  type VariantGroupTally,
  type VariantTally,
} from "./tally";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRuleContext,
  VariantRulePolicyView,
  VariantScanner,
} from "./types";

const RULE_ID = "language/variantCitations";
const CATEGORY = "language.variant.citation";
const INTERNAL_PROFILE_PATH = "variants.citation.internalConsistency";
const STYLE_PROFILE_PATH = "variants.citation.style";
const INTERNAL_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const POLICY_REASON = "Citation changes are not applied automatically; edit the citation in Word.";
const MANUAL_REASON =
  "Citation style changes need author-aware editing; edit the citation in Word.";

export const CITATION_EXCLUDED_REASON = "no bibliography or reference-list scope in the snapshot";

const AUTHOR_DATE_FORMS = ["paren-comma", "paren-space", "narrative", "year-first"] as const;
const NUMERIC_FORMS = ["square", "paren", "superscript"] as const;

type RenderResult = { text: string; exact: true } | { manual: string };

const LABEL_TOKENS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  [CITATION_GROUP.figureLabel]: { figure: "Figure", "fig-dot": "Fig.", fig: "Fig" },
  [CITATION_GROUP.tableLabel]: { table: "Table", "tbl-dot": "Tbl.", tbl: "Tbl" },
  [CITATION_GROUP.sectionLabel]: { section: "Section", "s-dot": "s.", "section-sign": "§" },
};

function renderDoi(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (targetFormId === "doi-url") {
    if (/^https?:\/\//iu.test(occurrence.text)) return { text: occurrence.text, exact: true };
    const prefix = /^doi:\s*/iu.exec(occurrence.text);
    if (prefix !== null) {
      return { text: `https://doi.org/${occurrence.text.slice(prefix[0].length)}`, exact: true };
    }
  }
  if (targetFormId === "doi-prefix") {
    const url = /^https?:\/\/(?:dx\.)?doi\.org\//iu.exec(occurrence.text);
    if (url !== null) {
      return { text: `doi:${occurrence.text.slice(url[0].length)}`, exact: true };
    }
    if (/^doi:\s*/iu.test(occurrence.text)) return { text: occurrence.text, exact: true };
  }
  return { manual: MANUAL_REASON };
}

function renderUrlScheme(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (targetFormId !== "http" && targetFormId !== "https") {
    return { manual: "That URL scheme cannot be rendered." };
  }
  if (!/^https?:\/\//iu.test(occurrence.text)) return { manual: MANUAL_REASON };
  return { text: occurrence.text.replace(/^https?:\/\//iu, `${targetFormId}://`), exact: true };
}

function render(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (occurrence.groupKey === CITATION_GROUP.etAl) {
    if (targetFormId === "dotted") return { text: "et al.", exact: true };
    if (targetFormId === "undotted") return { text: "et al", exact: true };
    return { manual: MANUAL_REASON };
  }
  if (occurrence.groupKey === CITATION_GROUP.system) return { manual: MANUAL_REASON };
  const legal = renderLegalLabel(occurrence.groupKey, targetFormId);
  if (legal !== null) return { text: legal, exact: true };
  const labels = LABEL_TOKENS[occurrence.groupKey];
  if (labels !== undefined) {
    const token = labels[targetFormId];
    if (token !== undefined) return { text: token, exact: true };
    return { manual: MANUAL_REASON };
  }
  if (occurrence.groupKey === CITATION_GROUP.doi) return renderDoi(occurrence, targetFormId);
  if (occurrence.groupKey === CITATION_GROUP.urlScheme) {
    return renderUrlScheme(occurrence, targetFormId);
  }
  return { manual: MANUAL_REASON };
}

const FORM_LABELS: Readonly<Record<string, string>> = {
  "author-date": "Author and date",
  numeric: "Numbered",
  "paren-comma": "Author-date with comma (Smith, 2020)",
  "paren-space": "Author-date with space (Smith 2020)",
  narrative: "Narrative citation Smith (2020)",
  "year-first": "Year-first citation (2020, Smith)",
  square: "Square-bracket numeric [1]",
  paren: "Parenthesis numeric (1)",
  superscript: "Superscript numeric marker",
  dotted: "et al.",
  undotted: "et al",
  figure: "Figure",
  "fig-dot": "Fig.",
  fig: "Fig",
  table: "Table",
  "tbl-dot": "Tbl.",
  tbl: "Tbl",
  section: "Section",
  "s-dot": "s.",
  "section-sign": "§",
  "doi-url": "https://doi.org/…",
  "doi-prefix": "doi:…",
  https: "https://",
  http: "http://",
};

const GROUP_LABELS: Readonly<Record<string, string>> = {
  [CITATION_GROUP.system]: "Citation system",
  [CITATION_GROUP.authorDate]: "Author-date citations",
  [CITATION_GROUP.numeric]: "Numeric citations",
  [CITATION_GROUP.etAl]: "et al. punctuation",
  [CITATION_GROUP.figureLabel]: "Figure labels",
  [CITATION_GROUP.tableLabel]: "Table labels",
  [CITATION_GROUP.sectionLabel]: "Section labels",
  [CITATION_GROUP.doi]: "DOI presentation",
  [CITATION_GROUP.urlScheme]: "URL scheme",
};

const GROUP_NOUNS: Readonly<Record<string, string>> = {
  [CITATION_GROUP.system]: "citation system",
  [CITATION_GROUP.authorDate]: "author-date citation",
  [CITATION_GROUP.numeric]: "numeric citation",
  [CITATION_GROUP.etAl]: "et al. form",
  [CITATION_GROUP.figureLabel]: "figure label",
  [CITATION_GROUP.tableLabel]: "table label",
  [CITATION_GROUP.sectionLabel]: "section label",
  [CITATION_GROUP.doi]: "DOI form",
  [CITATION_GROUP.urlScheme]: "URL scheme",
};

function citationSettings(policy: VariantRulePolicyView) {
  return resolveVariants(policy.profile).citation;
}

function citationExpectation(
  policy: VariantRulePolicyView,
  groupKey?: string,
): VariantProfileExpectation {
  if (policy.profileFree === true) return { mode: "silent" };
  const settings = citationSettings(policy);
  if (groupKey === CITATION_GROUP.authorDate && settings.style === "author-date") {
    return { mode: "one_of", formIds: [...AUTHOR_DATE_FORMS] };
  }
  if (groupKey === CITATION_GROUP.numeric && settings.style === "numeric") {
    return { mode: "one_of", formIds: [...NUMERIC_FORMS] };
  }
  return { mode: "silent" };
}

function citationProfilePatch(_formId: string, groupKey?: string): ProfilePatch | null {
  if (groupKey === CITATION_GROUP.authorDate) {
    return { path: ["variants", "citation", "style"], value: "author-date" };
  }
  if (groupKey === CITATION_GROUP.numeric) {
    return { path: ["variants", "citation", "style"], value: "numeric" };
  }
  return null;
}

/** The registered citation family adapter. */
export const CITATION_ADAPTER: VariantFamilyAdapter = {
  family: "citation",
  scanner: CITATION_SCANNER,
  profileExpectation: citationExpectation,
  render,
  exactRender: false,
  formLabel: (formId, groupKey = "") =>
    legalFormLabel(formId, groupKey) ?? FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => legalGroupName(groupKey) ?? GROUP_LABELS[groupKey] ?? groupKey,
  profilePatch: citationProfilePatch,
};

function groupStyleStatus(
  style: CitationStyle,
  groupKey: string,
): "allowed" | "disallowed" | "unrelated" {
  if (groupKey === CITATION_GROUP.authorDate) {
    if (style === "author-date") return "allowed";
    if (style === "numeric" || style === "footnote") return "disallowed";
    return "unrelated";
  }
  if (groupKey === CITATION_GROUP.numeric) {
    if (style === "numeric") return "allowed";
    if (style === "author-date" || style === "footnote") return "disallowed";
    return "unrelated";
  }
  return "unrelated";
}

function styleLabel(style: CitationStyle): string {
  if (style === "author-date") return "author-date";
  if (style === "numeric") return "numeric";
  if (style === "footnote") return "footnote";
  return "declared";
}

function expectedFor(occurrence: VariantOccurrence, dominant: string): string | undefined {
  const rendered = render(occurrence, dominant);
  return "exact" in rendered ? rendered.text : undefined;
}

function internalFindings(tally: VariantTally, style: CitationStyle): Finding[] {
  const findings: Finding[] = [];
  tally.groups.forEach((group) => {
    if (group.family !== "citation") return;
    if (groupStyleStatus(style, group.groupKey) === "disallowed") return;
    // A declared style already reports the other system as a policy violation.
    if (group.groupKey === CITATION_GROUP.system && style !== "none") return;
    if (group.forms.length < 2) return;
    const minority = minorityOccurrences(group);
    if (minority.dominant === null) return;
    const dominant = minority.dominant;
    const noun = legalGroupNoun(group.groupKey) ?? GROUP_NOUNS[group.groupKey] ?? "citation";
    minority.occurrences.forEach((occurrence) => {
      const expected = expectedFor(occurrence, dominant);
      findings.push(
        makeVariantFinding(occurrence, {
          ruleId: RULE_ID,
          category: CATEGORY,
          profilePath: INTERNAL_PROFILE_PATH,
          classification: "internal_inconsistency",
          message: `This ${noun} differs from the document's dominant form.`,
          ...(expected === undefined ? {} : { expected }),
          correctionReason: INTERNAL_REASON,
        }),
      );
    });
  });
  return findings;
}

function policyFindings(tally: VariantTally, style: CitationStyle): Finding[] {
  if (style === "none") return [];
  const findings: Finding[] = [];
  const label = styleLabel(style);
  tally.groups.forEach((group: VariantGroupTally) => {
    if (group.family !== "citation") return;
    if (groupStyleStatus(style, group.groupKey) !== "disallowed") return;
    group.occurrences
      .filter((occurrence) => occurrence.exempt === undefined)
      .forEach((occurrence) => {
        findings.push(
          makeVariantFinding(occurrence, {
            ruleId: RULE_ID,
            category: CATEGORY,
            profilePath: STYLE_PROFILE_PATH,
            classification: "policy_violation",
            message: `This citation does not use the ${label} style your profile expects.`,
            correctionReason: POLICY_REASON,
          }),
        );
      });
  });
  return findings;
}

/** Run the citation presentation rule over one rule context. */
export function findCitationVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings = citationSettings(ruleContext.policy);
  if (!settings.internalConsistency && settings.style === "none") return [];
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "citation"));
  const findings = [
    ...(settings.internalConsistency ? internalFindings(tally, settings.style) : []),
    ...policyFindings(tally, settings.style),
  ];
  return findings.sort(
    (left, right) =>
      left.range.start - right.range.start ||
      left.range.end - right.range.end ||
      left.message.localeCompare(right.message),
  );
}
