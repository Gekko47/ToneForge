/**
 * Numbering and internal reference rules: what points where, and whether the numbers
 * run on, and whether notes agree with the text. All are report-only: the repair is made in Word.
 */
import type { DeterministicRule } from "../ruleRegistry";
import { findAutomaticNumberingIssues } from "../../../rules/integrity/automaticNumbering";
import { findInternalReferenceIssues } from "../../../rules/integrity/internalReferences";
import { NOTE_CATEGORY, NOTE_RULE_ID } from "../../../rules/integrity/notes/noteCheck";
import { noteFindings } from "../noteReview";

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
];
