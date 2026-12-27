/**
 * Metadata descriptors for variant settings (Batch 19; usage descriptors Batch 30).
 *
 * Kept in a pure data module so `StyleVariantSettings.tsx` stays under the
 * 400-line source cap. Descriptors are appended beside the schema field they
 * expose; values are sparse and defaulted in `resolveVariants` (D18).
 */
export interface VariantSettingOption {
  readonly value: string;
  readonly label: string;
}

/** A spelling family, and an example of each of its two forms. */
export interface SpellingFamilyOption extends VariantSettingOption {
  readonly a: string;
  readonly b: string;
}

interface VariantSettingBase {
  readonly id: string;
  readonly section: string;
  readonly field: string;
  readonly label: string;
  readonly help: string;
}

export type VariantSettingDescriptor =
  | (VariantSettingBase & {
      readonly control: "toggle";
      readonly defaultValue: boolean;
    })
  | (VariantSettingBase & {
      readonly control: "select";
      readonly defaultValue: string;
      readonly options: readonly VariantSettingOption[];
    })
  | (VariantSettingBase & {
      readonly control: "list";
      readonly defaultValue: readonly string[];
      readonly maxItems: number;
    })
  | (VariantSettingBase & {
      readonly control: "preferenceMap";
      readonly defaultValue: string;
      readonly families: readonly SpellingFamilyOption[];
    });

const USAGE_TOGGLE_OPTIONS: readonly VariantSettingOption[] = [
  { value: "unspecified", label: "Not set" },
  { value: "allow", label: "Allowed" },
  { value: "avoid", label: "Avoid" },
];

const PASSIVE_USAGE_OPTIONS: readonly VariantSettingOption[] = [
  { value: "unspecified", label: "Not set" },
  { value: "avoid", label: "Avoid" },
];

const SPELLING_FAMILIES_FOR_UI: readonly SpellingFamilyOption[] = [
  { value: "our", label: "-our or -or", a: "colour", b: "color" },
  { value: "re", label: "-re or -er", a: "centre", b: "center" },
  { value: "ise", label: "-ise or -ize", a: "organise", b: "organize" },
  { value: "yse", label: "-yse or -yze", a: "analyse", b: "analyze" },
  { value: "ll", label: "-ll- or -l-", a: "travelled", b: "traveled" },
  { value: "ogue", label: "-ogue or -og", a: "catalogue", b: "catalog" },
  { value: "ence", label: "-ence or -ense", a: "defence", b: "defense" },
  { value: "aeoe", label: "-ae- or -e-", a: "anaemia", b: "anemia" },
  { value: "compound", label: "Joined or hyphenated", a: "email", b: "e-mail" },
];

/** Registered descriptors; family batches append theirs beside the schema field. */
export const VARIANT_SETTING_DESCRIPTORS: readonly VariantSettingDescriptor[] = [
  {
    id: "units.internalConsistency",
    section: "units",
    field: "internalConsistency",
    label: "Check that units are written one way",
    help: "Reports measurements that mix symbols, spellings, spacing or symbol case.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "units.systemMix",
    section: "units",
    field: "systemMix",
    label: "Flag metric and imperial units mixed in one document",
    help: "Reports a document using both unit systems as a possible inconsistency.",
    control: "toggle",
    defaultValue: false,
  },
  {
    id: "numbers.internalConsistency",
    section: "numbers",
    field: "internalConsistency",
    label: "Check that numbers and dates are written one way",
    help: "Reports mixed separators, date shapes, times, ranges, percentages, currency and ordinals.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "punctuation.serialComma",
    section: "punctuation",
    field: "serialComma",
    label: "Serial comma preference",
    help: "Sets whether lists take a serial comma, or leaves it unspecified.",
    control: "select",
    defaultValue: "unspecified",
    options: [
      { value: "unspecified", label: "Not set" },
      { value: "serial", label: "Serial comma (a, b, and c)" },
      { value: "nonSerial", label: "No serial comma (a, b and c)" },
    ],
  },
  {
    id: "capitalisation.internalConsistency",
    section: "capitalisation",
    field: "internalConsistency",
    label: "Check that capitals are used one way",
    help: "Reports defined terms, recurring terms, acronyms and headings that use different capitalisation.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "abbreviations.internalConsistency",
    section: "abbreviations",
    field: "internalConsistency",
    label: "Check that abbreviations are used one way",
    help: "Reports abbreviations defined two ways, defined terms abbreviated two ways, and defined terms written later with a different plural, hyphenation or possessive.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "abbreviations.firstUse",
    section: "abbreviations",
    field: "firstUse",
    label: "Check that abbreviations are spelled out",
    help: "Reports one never spelled out, or used before it is.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "abbreviations.known",
    section: "abbreviations",
    field: "known",
    label: "Abbreviations your readers know",
    help: "These need no explanation. One per line.",
    control: "list",
    defaultValue: [],
    maxItems: 200,
  },
  {
    id: "spelling.internalConsistency",
    section: "spelling",
    field: "internalConsistency",
    label: "Check that spelling is the same throughout",
    help: "Reports the less common of two spellings.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "spelling.enforceLocale",
    section: "spelling",
    field: "enforceLocale",
    label: "Check spelling against the language above",
    help: "Covers British and American spelling only.",
    control: "toggle",
    defaultValue: false,
  },
  {
    id: "spelling.exceptions",
    section: "spelling",
    field: "exceptions",
    label: "Spelling exceptions",
    help: "Never reported. One per line.",
    control: "list",
    defaultValue: [],
    maxItems: 200,
  },
  {
    id: "spelling.preferred",
    section: "spelling",
    field: "preferred",
    label: "Preferred spelling families",
    help: "Choose a preferred form for any spelling family.",
    control: "preferenceMap",
    defaultValue: "",
    families: SPELLING_FAMILIES_FOR_UI,
  },
  {
    id: "citation.internalConsistency",
    section: "citation",
    field: "internalConsistency",
    label: "Check that citations are written one way",
    help: "Reports citations, labels and DOI or URL forms that mix presentation styles.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "citation.style",
    section: "citation",
    field: "style",
    label: "Citation style",
    help: "Sets the citation style your profile expects, or leaves it undeclared.",
    control: "select",
    defaultValue: "none",
    options: [
      { value: "none", label: "Not set" },
      { value: "author-date", label: "Author-date (Smith, 2020)" },
      { value: "numeric", label: "Numeric [1]" },
      { value: "footnote", label: "Footnote" },
    ],
  },
  {
    id: "names.internalConsistency",
    section: "names",
    field: "internalConsistency",
    label: "Check that each company has one name",
    help: "Reports Acme Limited beside Acme Ltd, or a full name after its short one.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "usage.contractions",
    section: "usage",
    field: "contractions",
    label: "Contractions",
    help: "Flags contractions when your profile avoids them.",
    control: "select",
    defaultValue: "unspecified",
    options: USAGE_TOGGLE_OPTIONS,
  },
  {
    id: "usage.firstPerson",
    section: "usage",
    field: "firstPerson",
    label: "First-person pronouns",
    help: "Flags first-person pronouns when your profile avoids them.",
    control: "select",
    defaultValue: "unspecified",
    options: USAGE_TOGGLE_OPTIONS,
  },
  {
    id: "usage.fragmentsInLists",
    section: "usage",
    field: "fragmentsInLists",
    label: "Fragments in lists",
    help: "Reports list items and headings with no finite verb.",
    control: "select",
    defaultValue: "unspecified",
    options: USAGE_TOGGLE_OPTIONS,
  },
  {
    id: "usage.passive",
    section: "usage",
    field: "passive",
    label: "Passive voice",
    help: "Reports possible passive voice (heuristic).",
    control: "select",
    defaultValue: "unspecified",
    options: PASSIVE_USAGE_OPTIONS,
  },
];
