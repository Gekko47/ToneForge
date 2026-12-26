/**
 * What the report says about itself: numbering, references, notes, sources, leftovers,
 * abbreviations and figures. All are report-only: the repair is made in Word.
 */
import type { DeterministicRule } from "../ruleRegistry";
import { resolveVariants } from "../../../core/domain/StyleProfileVariants";
import {
  FIRST_USE_CATEGORY,
  FIRST_USE_RULE_ID,
  findAbbreviationFirstUse,
} from "../../../rules/integrity/abbreviationFirstUse";
import { findAutomaticNumberingIssues } from "../../../rules/integrity/automaticNumbering";
import { findInternalReferenceIssues } from "../../../rules/integrity/internalReferences";
import { NOTE_CATEGORY, NOTE_RULE_ID } from "../../../rules/integrity/notes/noteCheck";
import {
  UNFINISHED_CATEGORY,
  UNFINISHED_RULE_ID,
  findUnfinishedText,
} from "../../../rules/integrity/unfinished";
import { FIGURES_RULE_ID, FIGURE_CATEGORIES } from "../../../rules/figures/checkFigures";
import { SOURCES_CATEGORY, SOURCES_RULE_ID } from "../../../rules/integrity/sourceList";
import { noteFindings } from "../noteReview";
import { figureReview, sourceReview } from "../selfChecks";

const REPORT_ONLY = {
  group: "integrity",
  scope: "paragraph",
  filterCategories: [],
  profilePaths: [],
  requiresProfile: false,
  classification: "possible_inconsistency",
  correctable: false,
} as const;

export const INTEGRITY_RULES: readonly DeterministicRule[] = [
  {
    ...REPORT_ONLY,
    id: "integrity/internalReferences",
    category: "integrity.reference",
    emits: ["integrity.reference"],
    analyze: (ruleContext) => findInternalReferenceIssues(ruleContext),
  },
  {
    ...REPORT_ONLY,
    id: "integrity/automaticNumbering",
    category: "integrity.numbering",
    emits: ["integrity.numbering"],
    analyze: ({ context, examinedNodes }) =>
      findAutomaticNumberingIssues(
        examinedNodes,
        new Map(
          context.formatting.paragraphs.flatMap(({ nodeId, styleName }) =>
            nodeId === undefined ? [] : [[nodeId, styleName ?? ""] as const],
          ),
        ),
      ),
  },
  {
    ...REPORT_ONLY,
    id: NOTE_RULE_ID,
    category: NOTE_CATEGORY,
    emits: [NOTE_CATEGORY],
    analyze: ({ context }) => noteFindings(context),
  },
  {
    ...REPORT_ONLY,
    id: UNFINISHED_RULE_ID,
    category: UNFINISHED_CATEGORY,
    emits: [UNFINISHED_CATEGORY],
    analyze: ({ examinedNodes }) => findUnfinishedText(examinedNodes),
  },
  {
    ...REPORT_ONLY,
    id: FIRST_USE_RULE_ID,
    category: FIRST_USE_CATEGORY,
    emits: [FIRST_USE_CATEGORY],
    profilePaths: ["variants.abbreviations.firstUse", "variants.abbreviations.known"],
    analyze: ({ policy, examinedNodes }) => {
      const { firstUse, known } = resolveVariants(policy.profile).abbreviations;
      if (!firstUse) return [];
      // The profile's own rule already answers for the ones it lists.
      const listed = Object.keys(policy.profile.language?.abbreviations?.approved ?? {});
      return findAbbreviationFirstUse(examinedNodes, [...known, ...listed]);
    },
  },
  {
    ...REPORT_ONLY,
    id: SOURCES_RULE_ID,
    category: SOURCES_CATEGORY,
    emits: [SOURCES_CATEGORY],
    analyze: ({ context }) => [...sourceReview(context).findings],
  },
  {
    // Shown under Substance: it concerns what the report says, not how it is written (ADR-0187).
    ...REPORT_ONLY,
    id: FIGURES_RULE_ID,
    category: FIGURE_CATEGORIES.sum,
    emits: Object.values(FIGURE_CATEGORIES),
    filterCategories: Object.values(FIGURE_CATEGORIES),
    classification: "internal_inconsistency",
    analyze: ({ context }) => [...figureReview(context).findings],
  },
];
