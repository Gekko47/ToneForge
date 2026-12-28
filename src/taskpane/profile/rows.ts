/**
 * The rows of a profile: what each is called, which settings it holds and what
 * it says when closed (ADR-0195).
 *
 * One list serves the page, the count of changes and the history, so all three
 * name a setting the same way. Pure: a profile in, words out.
 */
import {
  DATE_SHAPE_LABELS,
  LOCALE_DATE_SHAPES,
  type StyleProfile,
} from "../../core/domain/StyleProfile";
import type { ProfileHalf } from "../../core/domain/profileHalves";
import { isUnset } from "../../core/domain/unsetSettings";
import { resolveVariants } from "../../core/domain/StyleProfileVariants";

export interface ProfileRow {
  readonly id: string;
  readonly title: string;
  readonly half: ProfileHalf;
  /** The settings this row owns, as paths into the profile. */
  readonly paths: readonly string[];
  /** The present choice in a few words. */
  readonly value: (profile: StyleProfile) => string;
}

export const NOT_SET = "Not set";

/** The languages a profile can name, in words. */
export const LANGUAGE_NAMES: Readonly<Record<StyleProfile["language"]["locale"], string>> = {
  "en-US": "American",
  "en-GB": "British",
  "en-AU": "Australian",
  "en-CA": "Canadian",
  "en-IE": "Irish",
  "en-NZ": "New Zealand",
};

/** The first two parts, and how many more there are. */
function brief(parts: readonly (string | false | undefined)[]): string {
  const kept = parts.filter((part): part is string => typeof part === "string" && part !== "");
  if (kept.length === 0) return NOT_SET;
  const more = kept.length - 2;
  return kept.slice(0, 2).join(", ") + (more > 0 ? ` and ${more} more` : "");
}

function counted(count: number, one: string, many = `${one}s`): string | false {
  return count > 0 && `${count} ${count === 1 ? one : many}`;
}

function words(value: string): string {
  const spaced = value.replace(/[-_]/gu, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

type LanguageOf = StyleProfile["language"];

function style(
  id: string,
  title: string,
  paths: readonly string[],
  value: (profile: StyleProfile, language: LanguageOf) => string,
): ProfileRow {
  return {
    id,
    title,
    half: "deterministic",
    paths,
    value: (profile) => value(profile, profile.language),
  };
}

function tone(
  id: string,
  title: string,
  groups: readonly string[],
  value: (semantic: StyleProfile["semantic"]) => string,
): ProfileRow {
  return {
    id,
    title,
    half: "semantic",
    paths: groups.map((group) => `semantic.${group}`),
    value: (profile) => value(profile.semantic),
  };
}

export const PROFILE_ROWS: readonly ProfileRow[] = [
  style(
    "language-terminology",
    "Terminology",
    [
      "language.terminology",
      "language.legacyPreferredTerminology",
      "language.bannedTerms",
      "language.requiredTerms",
    ],
    (_profile, language) =>
      brief([
        counted(language.terminology.length, "preferred term"),
        counted(language.bannedTerms.length, "banned term"),
        counted(language.requiredTerms.length, "required term"),
      ]),
  ),
  style(
    "language-spelling",
    "Spelling",
    ["language.locale", "houseStyle.spellingVariant", "variants.spelling"],
    (profile, language) => {
      const spelling = resolveVariants(profile).spelling;
      return brief([
        spelling.enforceLocale && LANGUAGE_NAMES[language.locale],
        counted(Object.values(spelling.preferred).filter(Boolean).length, "chosen form"),
        counted(spelling.exceptions.length, "exception"),
      ]);
    },
  ),
  style(
    "language-capitalisation",
    "Capitals",
    [
      "language.capitalisation",
      "houseStyle.capitalization.titleCaseWords",
      "variants.capitalisation",
    ],
    (_profile, { capitalisation }) =>
      brief([
        counted(capitalisation.properNouns.length, "capitalised term"),
        counted(capitalisation.prohibitedCapitalised.length, "lower-case term"),
        capitalisation.headingCase !== undefined && `${capitalisation.headingCase} case headings`,
      ]),
  ),
  style(
    "language-abbreviations",
    "Abbreviations",
    ["language.abbreviations", "variants.abbreviations"],
    (profile, { abbreviations }) =>
      brief([
        counted(Object.keys(abbreviations.approved).length, "approved", "approved"),
        counted(abbreviations.prohibitedVariants.length, "banned", "banned"),
        (abbreviations.requireFirstUseExpansion === true ||
          resolveVariants(profile).abbreviations.firstUse) &&
          "Spelled out first",
        abbreviations.punctuation === "dotted" && "Full stops",
        abbreviations.punctuation === "undotted" && "No full stops",
      ]),
  ),
  style("language-names", "Company names", ["variants.names"], (profile) =>
    resolveVariants(profile).names.internalConsistency ? "One name each" : "Not checked",
  ),
  style("language-usage", "Contractions and voice", ["variants.usage"], (profile) => {
    const usage = resolveVariants(profile).usage;
    return brief([
      usage.contractions !== "unspecified" && `Contractions: ${usage.contractions}`,
      usage.firstPerson !== "unspecified" && `First person: ${usage.firstPerson}`,
      usage.passive !== "unspecified" && `Passive: ${usage.passive}`,
      usage.fragmentsInLists !== "unspecified" && `Fragments: ${usage.fragmentsInLists}`,
    ]);
  }),
  style(
    "language-numbers",
    "Numbers",
    [
      "language.numbers",
      "typography.decimalSeparator",
      "typography.thousandsSeparator",
      "variants.numbers",
    ],
    (profile, { numbers }) => {
      const { typography } = profile;
      const mark = { none: "", space: " ", comma: "," }[typography.thousandsSeparator];
      const thousands = !isUnset(profile, "typography.thousandsSeparator");
      const point = !isUnset(profile, "typography.decimalSeparator");
      const decimal = typography.decimalSeparator === "dot" ? "." : ",";
      return brief([
        thousands || point ? `1${thousands ? mark : ""}234${point ? `${decimal}5` : ""}` : false,
        !isUnset(profile, "language.numbers.percentageSpacing") &&
          (numbers.percentageSpacing === "space" ? "10 %" : "10%"),
      ]);
    },
  ),
  style("language-dates", "Dates", ["language.dates"], (profile, { dates, locale }) => {
    if (isUnset(profile, "language.dates.formats")) return NOT_SET;
    const chosen = dates.formats.find((format) => format.preferred) ?? dates.formats[0];
    if (chosen === undefined) return `${LOCALE_DATE_SHAPES[locale].format}, from the language`;
    const label = (DATE_SHAPE_LABELS as Record<string, string>)[chosen.id] ?? chosen.format;
    // "day first with the month named (31 May 2026)": the example says it all.
    return /\(([^)]+)\)/u.exec(label)?.[1] ?? chosen.format;
  }),
  style("language-time", "Times", ["language.time"], (_profile, { time }) =>
    brief([
      time.format !== undefined && `${time.format}-hour`,
      time.spacing !== undefined && (time.spacing === "space" ? "9 pm" : "9pm"),
      time.meridiemCase !== undefined && `${words(time.meridiemCase)} case`,
    ]),
  ),
  style("language-currency", "Currency", ["language.currency"], (profile, { currency }) => {
    const named = !isUnset(profile, "language.currency.representation");
    const spaced = !isUnset(profile, "language.currency.symbolSpacing");
    if (!named && !spaced) return NOT_SET;
    const gap = currency.symbolSpacing === "space" ? " " : "";
    return currency.representation === "symbol" ? `£${gap}100` : `GBP${gap}100`;
  }),
  style("language-units", "Units", ["language.units", "variants.units"], (profile, { units }) =>
    brief([
      !isUnset(profile, "language.units.valueSpacing") &&
        (units.valueSpacing === "space" ? "10 kg" : "10kg"),
      counted(Object.keys(units.symbols).length, "chosen symbol"),
    ]),
  ),
  style(
    "language-lists",
    "Lists",
    ["language.lists", "variants.punctuation"],
    (profile, language) => {
      const serial = resolveVariants(profile).punctuation.serialComma;
      return brief([
        serial === "serial" && "a, b, and c",
        serial === "nonSerial" && "a, b and c",
        language.lists && "Items agree",
      ]);
    },
  ),
  style("language-citations", "Citations and labels", ["variants.citation"], (profile) => {
    const { style: chosen } = resolveVariants(profile).citation;
    return chosen === "none" ? NOT_SET : words(chosen);
  }),
  style(
    "typography-quotes",
    "Quotes and brackets",
    [
      "typography.doubleQuotes",
      "typography.singleQuotes",
      "typography.apostrophes",
      "language.delimiterPairing",
    ],
    (profile) => {
      const { doubleQuotes, singleQuotes, apostrophes } = profile.typography;
      const kinds = [
        !isUnset(profile, "typography.doubleQuotes") && ["Double", doubleQuotes],
        !isUnset(profile, "typography.singleQuotes") && ["single", singleQuotes],
        !isUnset(profile, "typography.apostrophes") && ["apostrophes", apostrophes],
      ].filter((kind) => kind !== false) as [string, string][];
      const forms = new Set(kinds.map(([, form]) => form));
      if (kinds.length === 3 && forms.size === 1) return words(doubleQuotes);
      return brief(kinds.map(([kind, form], at) => (at === 0 ? words(kind) : kind) + ` ${form}`));
    },
  ),
  style(
    "typography-dashes",
    "Dashes and ellipses",
    ["typography.emDash", "typography.enDashSpacing", "typography.ellipsis"],
    (profile) =>
      brief([
        !isUnset(profile, "typography.emDash") &&
          (profile.typography.emDash === "em" ? "Em dash" : "Hyphen for a dash"),
        !isUnset(profile, "typography.ellipsis") &&
          { ellipsis: "…", "three-dots": "...", "spaced-dots": ". . ." }[
            profile.typography.ellipsis
          ],
      ]),
  ),
  style(
    "typography-spacing",
    "Spacing",
    [
      "typography.normaliseWhitespace",
      "typography.flagTabs",
      "typography.nonBreakingSpace",
      "typography.slashSpacing",
      "typography.spaceBeforeParenthesis",
      "typography.spaceAfterHyphen",
    ],
    ({ typography }) => {
      const checks = [
        typography.normaliseWhitespace,
        typography.flagTabs,
        typography.nonBreakingSpace === "flag",
        typography.slashSpacing !== "none",
        typography.spaceBeforeParenthesis,
        typography.spaceAfterHyphen,
      ].filter(Boolean).length;
      return checks === 0 ? "Not checked" : `${checks} of 6 checked`;
    },
  ),
  style("formatting", "Word styles", ["formatting"], (profile) =>
    brief([
      !isUnset(profile, "formatting.bodyStyle") &&
        `Body: ${profile.formatting.bodyStyle.styleName}`,
      counted(Object.values(profile.formatting.headings).filter(Boolean).length, "heading style"),
    ]),
  ),
  style("structure", "Headings", ["structure"], ({ structure }) =>
    brief([
      structure.allowSkippedHeadingLevels === true ? "Levels may skip" : "No skipped levels",
      structure.maxHeadingLevel !== undefined && `${structure.maxHeadingLevel} levels at most`,
    ]),
  ),
  tone("tone-voice", "Voice and tone", ["tone", "voice", "register", "formality"], (semantic) =>
    brief([
      words(semantic.tone.primary),
      ["first", "third"].includes(semantic.voice.person)
        ? `${semantic.voice.person} person`
        : semantic.voice.person,
    ]),
  ),
  tone(
    "tone-assertions",
    "Assertions and qualification",
    ["assertionStyle", "qualificationStyle"],
    (semantic) => words(semantic.assertionStyle.strength),
  ),
  tone(
    "tone-evidence",
    "Evidence and uncertainty",
    ["evidenceFraming", "uncertaintyStyle"],
    (semantic) => `${words(semantic.evidenceFraming.attribution)} attribution`,
  ),
  tone(
    "tone-structure",
    "Sentences and paragraphs",
    ["sentenceArchitecture", "paragraphArchitecture", "transitions"],
    (semantic) => `About ${semantic.sentenceArchitecture.targetWords} words a sentence`,
  ),
  tone(
    "tone-agency",
    "Agency and conclusions",
    ["agency", "rhetoricalStyle", "conclusionStyle"],
    (semantic) => `${words(semantic.conclusionStyle.form)} conclusions`,
  ),
  tone("tone-technicality", "Technicality", ["technicality"], (semantic) =>
    words(semantic.technicality.density),
  ),
  tone(
    "tone-expert",
    "Expert reports",
    [
      "lexicalPreferences.toneAllow",
      "lexicalPreferences.factualSections",
      "lexicalPreferences.legalConclusionsExpected",
    ],
    ({ lexicalPreferences }) =>
      brief([
        counted(lexicalPreferences.toneAllow?.length ?? 0, "allowed word"),
        lexicalPreferences.legalConclusionsExpected === true && "Legal conclusions asked for",
      ]),
  ),
  tone(
    "tone-words",
    "Words and notes",
    [
      "lexicalPreferences.toneAvoid",
      "lexicalPreferences.prefersNeutralVerbs",
      "lexicalPreferences.evaluativeLanguage",
      "notes",
    ],
    (semantic) =>
      brief([
        counted(semantic.lexicalPreferences.toneAvoid.length, "avoided word"),
        counted(semantic.notes.length, "note"),
      ]),
  ),
];

const ROW_BY_ID = new Map(PROFILE_ROWS.map((row) => [row.id, row]));

export function profileRow(id: string): ProfileRow {
  const row = ROW_BY_ID.get(id);
  if (row === undefined) throw new Error(`Unknown profile row "${id}"`);
  return row;
}
