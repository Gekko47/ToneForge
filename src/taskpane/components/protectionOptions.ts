/** What the Protection rows offer: each flag, scope and rule choice, with its label. */
import type {
  GOVERNANCE_RULE_SOURCES,
  ProtectionPolicy,
  ScopePolicy,
} from "../../core/domain/GovernanceProfile";

/** The protection flags the author may change, in the order they are shown. */
export const PROTECTION_FLAGS: ReadonlyArray<{
  key: keyof Omit<ProtectionPolicy, "userLockedRanges">;
  label: string;
  detail: string;
  /** Confirm before saving this one switched off. */
  safetyCritical: boolean;
}> = [
  {
    key: "protectQuotedText",
    label: "Never change text inside quotation marks",
    detail: "Quoted text is someone else's words.",
    safetyCritical: true,
  },
  {
    key: "protectTrackedDeletions",
    label: "Never change text marked as a tracked deletion",
    detail: "A deletion a reviewer made is not ours to rewrite.",
    safetyCritical: true,
  },
  {
    key: "protectCaptions",
    label: "Never change captions",
    detail: "Figure and table captions carry numbering the author controls.",
    safetyCritical: true,
  },
  {
    key: "protectComments",
    label: "Never change comment text",
    detail: "Comments are addressed to a person, not edited as prose.",
    safetyCritical: true,
  },
  {
    key: "protectTextBoxes",
    label: "Never change text boxes",
    detail: "Text boxes hold positioned content outside the body flow.",
    safetyCritical: false,
  },
  {
    key: "protectShapes",
    label: "Never change shape text",
    detail: "Shape text belongs to the drawing rather than the surrounding prose.",
    safetyCritical: false,
  },
  {
    key: "protectAltText",
    label: "Never change image alt text",
    detail: "Alt text is a description, not body copy.",
    safetyCritical: false,
  },
  {
    key: "protectFootnotes",
    label: "Never change footnotes and endnotes",
    detail: "Notes carry citations that must not drift.",
    safetyCritical: false,
  },
  {
    key: "protectFields",
    label: "Never change field content",
    detail: "Fields are recalculated by Word; editing the result is lost work.",
    safetyCritical: false,
  },
  {
    key: "protectHeadersFooters",
    label: "Never change headers and footers",
    detail: "Off by default because most documents have none.",
    safetyCritical: false,
  },
];

/**
 * The scope policy flags that are booleans.
 *
 * `ScopePolicy` also carries `mandatoryScopes`, which is a list of scope kinds
 * rather than a flag. `BooleanScopeFlag` is the difference, derived rather than
 * written out so a new boolean flag in the schema is usable here without editing
 * this file, and so a checkbox can never be pointed at the list.
 */
export type BooleanScopeFlag = {
  [K in keyof ScopePolicy]: ScopePolicy[K] extends boolean ? K : never;
}[keyof ScopePolicy];

/** The scope a mandatory-scope checkbox names. Mirrors `ScopeKind` structurally. */
export type MandatoryScope =
  | "headings"
  | "lists"
  | "tables"
  | "sections"
  | "headersFooters"
  | "textBoxes"
  | "fields"
  | "contentControls"
  | "shapes";

/**
 * The scope flags, split by whether turning one on widens or narrows analysis.
 *
 * Narrowing is listed first because it is the destructive direction: every
 * exclusion makes a coverage report smaller, and a policy that excludes enough
 * reads as a clean document.
 *
 * `key` is narrowed to the *boolean* scope flags rather than `keyof ScopePolicy`.
 * `ScopePolicy` also carries `mandatoryScopes`, which is a list, and letting a
 * checkbox bind to it would render a list in a control typed `boolean`.
 */
export const SCOPE_FLAGS: ReadonlyArray<{
  key: BooleanScopeFlag;
  label: string;
  widens: boolean;
}> = [
  { key: "includeHeadersFooters", label: "Headers and footers", widens: false },
  { key: "includeComments", label: "Comments", widens: false },
  { key: "includeTextBoxes", label: "Text boxes", widens: false },
  { key: "includeShapes", label: "Shapes", widens: false },
  { key: "includeSmartArt", label: "SmartArt", widens: false },
  { key: "includeContentControls", label: "Content controls", widens: false },
  { key: "includeFields", label: "Fields", widens: false },
  { key: "includeImages", label: "Images", widens: false },
  { key: "includeTables", label: "Tables", widens: true },
  // Section geometry. `widens: false` rather than `true`, because the honest
  // description is that it *narrows* the analysis: page setup is checked instead
  // of the whole document being read and compared. Both readings are defensible;
  // listing it under "always included" would put a checkbox there whose default
  // can be turned off, which is the inconsistency the split exists to avoid.
  { key: "includeSections", label: "Page setup and margins", widens: false },
  { key: "includeLists", label: "Lists", widens: true },
  { key: "includeBody", label: "Body text", widens: true },
];

/**
 * The scopes a policy can insist on, and the checkbox label for each.
 *
 * Spec §9 and §27 gate 12. A mandatory scope is one whose absence refuses Apply;
 * every other gap is a limitation the coverage report states and moves past. The
 * distinction is the whole of the control, so it is a visible per-scope choice
 * rather than a hidden constant — and it is only offered for a scope the
 * analysis scope is currently including, since making an excluded scope
 * mandatory is a contradiction the reader could not resolve.
 */
/**
 * The analysis-scope flag each mandatory scope depends on.
 *
 * `headings` follows `includeBody` and nothing else, because heading comparison
 * has no separate scope flag: §8.2 treats a document whose headings were not
 * examined as not fully checked even when every body paragraph was.
 *
 * One table rather than a `switch`, because a disabled row has to name the
 * control that resolves it and that name is this entry's on-screen label.
 * Deriving the dependency and the remedy from one entry means they cannot
 * disagree.
 */
export const MANDATORY_SCOPE_SOURCE: Readonly<Record<MandatoryScope, BooleanScopeFlag>> = {
  headings: "includeBody",
  lists: "includeLists",
  tables: "includeTables",
  sections: "includeSections",
  headersFooters: "includeHeadersFooters",
  textBoxes: "includeTextBoxes",
  fields: "includeFields",
  contentControls: "includeContentControls",
  shapes: "includeShapes",
};

/**
 * Whether the analysis scope currently *includes* a given scope kind.
 *
 * A mandatory scope the policy has excluded is a contradiction — it asks for an
 * examination of content the same policy says to ignore — so the checkbox is
 * disabled rather than silently accepted.
 */
export function scopeIsIncluded(scope: ScopePolicy, kind: MandatoryScope): boolean {
  return scope[MANDATORY_SCOPE_SOURCE[kind]];
}

/** The on-screen label of the scope control that turns a mandatory scope back on. */
export function scopeLabelFor(kind: MandatoryScope): string {
  return SCOPE_FLAGS.find((flag) => flag.key === MANDATORY_SCOPE_SOURCE[kind])?.label ?? kind;
}

export const MANDATORY_SCOPE_FLAGS: ReadonlyArray<{ scope: MandatoryScope; label: string }> = [
  { scope: "headings", label: "Headings must be checked" },
  { scope: "lists", label: "Lists must be checked" },
  { scope: "tables", label: "Tables must be checked" },
  { scope: "sections", label: "Page setup must be checked" },
  { scope: "headersFooters", label: "Headers and footers must be checked" },
  { scope: "textBoxes", label: "Text boxes must be checked" },
  { scope: "fields", label: "Fields must be checked" },
  { scope: "contentControls", label: "Content controls must be checked" },
  { scope: "shapes", label: "Shapes must be checked" },
];

export const SOURCE_LABEL: Readonly<Record<(typeof GOVERNANCE_RULE_SOURCES)[number], string>> = {
  typography: "Typography",
  "language.terminology.preferred": "Preferred terms",
  formatting: "Formatting",
  semantic: "Tone",
  protection: "Protection",
};

export const SEVERITY_OPTIONS = [
  { key: "mandatory", text: "Must be reviewed before any change" },
  { key: "advisory", text: "Reported" },
  { key: "informational", text: "Reported for information" },
];
