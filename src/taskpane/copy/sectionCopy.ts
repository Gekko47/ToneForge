/**
 * The one place a page or section states its purpose.
 *
 * Section prose was the pane's largest copy defect: ninety-one `tf-sub`
 * paragraphs, several of them four or five sentences, each explaining the product
 * where the reader needed one instruction. A page cannot be shortened twice — it
 * drifts back as soon as the next feature is added — so the theses live here as
 * data and a test holds them to a budget.
 *
 * **A thesis is the instruction, not the rationale.** "Check what ToneForge may
 * change" is a thesis. "Checked items are never changed, unchecking one is a
 * deliberate decision, and four ask first" is three facts and a rationale; the
 * controls and the confirmation dialog carry it instead.
 *
 * **Nothing is dropped, only relocated.** Where a sentence made a claim that
 * appears nowhere else, that claim is folded into the thesis rather than deleted:
 * `governance.scope` still says the coverage report names the excluded content,
 * and `settings.trackedEditing` still says Track Changes cannot be bypassed. A
 * thesis that is shorter because a safety claim vanished is a regression, not a
 * tidy-up.
 *
 * Rationale that genuinely needs prose — the consent disclosure on Semantic
 * Style, the version rule on Governance — lives in the page's own disclosure or
 * in `docs/privacy-security.md`, and the thesis names the surface instead of
 * repeating it.
 */
export interface SectionCopy {
  /** One short instruction. Budgeted by `MAX_THESIS_WORDS`, one sentence. */
  readonly thesis: string;
}

/**
 * Every page-level and section-level thesis, keyed by surface.
 *
 * Keys are `page.section` so a reader can find one without opening the component,
 * and so a renamed section fails the reference rather than leaving an unused
 * entry behind.
 */
export const SECTION_COPY = {
  "governance.policy": { thesis: "Overrides the learned profile; each save is a new version." },
  "governance.rules": { thesis: "One rule per finding kind; auto-fix off still reports." },
  "governance.protection": { thesis: "Check what ToneForge may change." },
  "governance.scope": { thesis: "Unchecked categories are not analysed; the report names them." },
  "governance.mandatory": {
    thesis: "Unreadable required scopes refuse Apply; body text is always required.",
  },
  "settings.sending": { thesis: "Each permission covers one feature and sends only its text." },
  "settings.trackedEditing": {
    thesis: "Changes are Word revisions; Track Changes is never bypassed.",
  },
  "settings.scanning": { thesis: "Choose when ToneForge checks this document." },
  "settings.styling": {
    thesis: "Choose how ToneForge follows the Office or system appearance.",
  },
  "profileRecord.revisions": {
    thesis: "Published versions are immutable; reviews use the active version.",
  },
  "consistencyReview.intro": {
    thesis: "Finds figures, dates, or terms that disagree across the document.",
  },
  "consistencyReview.scope": {
    thesis: "Whole-document review, not selection; separate consent, on request.",
  },
  "semanticStyle.identify": { thesis: "Identifying sends only your sample, and never stores it." },
  "semanticStyle.profiles": { thesis: "A profile is the voice review matches." },
  "semanticStyle.editor": { thesis: "How the writing sounds, not how it is punctuated." },
  "semanticStyle.selectedText": {
    thesis: "Identified from your sample; edit below to match your voice.",
  },
  "deterministicStyle.editor": { thesis: "These rules define what Deterministic Review checks." },
  "deterministicStyle.preferredTerminology": {
    thesis: "House spellings; replacements offered, never automatic.",
  },
  "deterministicStyle.requiredTerms": {
    thesis: "Required words are reported when absent, never inserted.",
  },
  "deterministicStyle.listConsistency": {
    thesis: "Majority convention wins; deviations reported, never rewritten.",
  },
  "deterministicStyle.delimiterPairing": {
    thesis: "Odd quote or bracket counts reported, never rewritten.",
  },
  "deterministicStyle.typographyPointer": {
    thesis: "Typography settings are in the Typography section below.",
  },
  "deterministicStyle.percentSpacing": {
    thesis: "Percent spacing lives under Language → Numbers.",
  },
  "debuggingPanel.why": {
    thesis: "Current blockers only, with the setting behind each.",
  },
  "review.noProfile": { thesis: "No scan has run, so there is nothing to report." },
  "review.ignoredFindings": {
    thesis: "Ignored findings are not fixed, leave the count, remain detectable.",
  },
} as const satisfies Record<string, SectionCopy>;

export type SectionCopyId = keyof typeof SECTION_COPY;

/** A thesis must fit one line of a narrow pane at the body size. */
export const MAX_THESIS_WORDS = 10;

/** A field hint is shorter still: it sits beside the label, not above the field. */
export const MAX_HINT_WORDS = 12;

/** A refusal states a cause and a next action, so it gets slightly more room. */
export const MAX_REFUSAL_WORDS = 20;

/** A pill value is a number or a two-word state. */
export const MAX_PILL_WORDS = 3;

/** Split on whitespace; hyphenated compounds count once, as a reader hears them. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

/**
 * How many sentences a string holds.
 *
 * A sentence end is a full stop, question mark or exclamation followed by
 * whitespace and a capital, or by the end of the string. That deliberately does
 * not split `1.5` (no whitespace after the point) or `e.g.` (the next word is
 * lower-case), which a bare `[.!?]\s` test does — and the first version of this
 * helper did, counting an abbreviation as the end of a sentence.
 */
export function sentenceCount(text: string): number {
  return text.split(/[.!?](?=\s+[A-Z]|\s*$)/).filter((part) => part.trim() !== "").length;
}
