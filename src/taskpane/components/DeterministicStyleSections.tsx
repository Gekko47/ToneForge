/**
 * DeterministicStyleSections — the §21 profile editor IA.
 *
 * Spec §4.1, §6 and §21. The four deterministic sections as collapsible blocks,
 * each marked with whether *this* Word host can read the content it governs.
 *
 * **Why the marking is per-section and not one banner.** A host that cannot read
 * page setup can still read the body perfectly, and a single "some sections are
 * unsupported" note tells the user nothing about which. More importantly, a
 * section that looks like the others is the failure §9 exists to prevent: a user
 * who sets a table style, never sees a table finding, and concludes the document
 * complies — when the table was never examined. The marking is on the section
 * that cannot be checked, not on the profile as a whole.
 *
 * **Why the sections are still editable when unsupported.** The host may be
 * replaced and the profile is a durable record of the house standard. Blocking
 * the edit would leave a user stuck with whatever default shipped, and the
 * standard would be wrong the moment they moved to a desktop Word. What is not
 * allowed is the edit looking effective; the section says what it will and will
 * not do on this host.
 */

import React from "react";
import {
  Button,
  Checkbox,
  Dropdown,
  Field,
  Input,
  Option,
  Radio,
  Textarea,
} from "@fluentui/react-components";
import ProfileSection from "./ProfileSection";
import ProfileSubsection from "./ProfileSubsection";
import TerminologyBulkAdd from "./TerminologyBulkAdd";
import { newTerminologyRule, nextTermId } from "../terminologyRows";
import {
  AbbreviationProfileSchema,
  CapitalisationProfileSchema,
  CurrencyProfileSchema,
  DateProfileSchema,
  DocumentFormattingProfileSchema,
  DocumentStructureProfileSchema,
  HeaderFooterStandardSchema,
  LanguageConventionProfileSchema,
  ListFormattingStandardSchema,
  NumberProfileSchema,
  PageStandardSchema,
  TableFormattingStandardSchema,
  TERMINOLOGY_SEED,
  TimeProfileSchema,
  TypographyRulesSchema,
  UnitProfileSchema,
  type AbbreviationProfile,
  type CapitalisationProfile,
  type CurrencyProfile,
  type DeterministicStyleProfile,
  type NumberProfile,
  type TerminologyRule,
  type UnitProfile,
  DATE_SHAPE_IDS,
  DATE_SHAPE_LABELS,
  LOCALE_OPTIONS,
  LOCALE_DATE_SHAPES,
} from "../../core/domain/StyleProfile";
import type { WordCapabilities } from "../../word/capabilityProbe";
import {
  familiesNotEnabled,
  standardIsRequested,
  STRUCTURAL_STANDARD_LABELS,
} from "../../formatting/structuralStandards";
import {
  formatTermList,
  formatTerminology,
  parseTermList,
  parseTerminology,
  type TermNouns,
} from "../settings/terminologyText";

export interface DeterministicStyleSectionsProps {
  profile: DeterministicStyleProfile;
  onChange: (next: DeterministicStyleProfile) => void;
  /**
   * The live capability set, or `null` before the probe has answered.
   *
   * `null` is a third state, not a synonym for unsupported: marking a section
   * unsupported before the probe has run would be a claim about the host nobody
   * made. Until it answers, the section simply carries no marking.
   */
  capabilities: WordCapabilities | null;
}

function set<K extends keyof DeterministicStyleProfile>(
  profile: DeterministicStyleProfile,
  key: K,
  value: DeterministicStyleProfile[K],
): DeterministicStyleProfile {
  return { ...profile, [key]: value };
}

/**
 * A number field that can be left blank.
 *
 * Blank is not zero. Every one of these standards is `optional()`, and a margin
 * of "unset" is a different claim from a margin of 0 points — so an empty input
 * removes the field rather than writing `0`.
 */
function numberOrUndefined(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function stringOrUndefined(raw: string): string | undefined {
  const trimmed = raw.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** The nine heading levels Word defines, as the keys the profile uses. */
const HEADING_LEVELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/** A text input bound to one optional string field of the formatting standard. */
function StyleTextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (next: string) => void;
}): React.ReactNode {
  return (
    <Field label={label}>
      <Input value={value ?? ""} onChange={(_event, data) => onChange(data.value)} />
    </Field>
  );
}

/** A number input bound to one optional bounded-integer field. */
function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  onChange: (next: string) => void;
}): React.ReactNode {
  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        value={value === undefined ? "" : String(value)}
        onChange={(_event, data) => onChange(data.value)}
      />
    </Field>
  );
}

/**
 * The "compare this" switch every structural standard carries.
 *
 * Each standard schema has its own `supported` flag, and the analyzer returns
 * nothing at all unless it is set — deliberately, so a profile parsed from an
 * older record cannot start firing findings nobody chose. That leaves the user
 * with no way to reach the check, so the switch is part of the field rather than
 * an implementation detail: the standard is stored either way, and this says
 * whether the review compares it.
 */
function CompareToggle({
  what,
  checked,
  onChange,
}: {
  /** What is being compared. Named, because four identically-labelled toggles are one toggle to a screen reader. */
  what: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}): React.ReactNode {
  return (
    <Checkbox
      checked={checked}
      onChange={(_event, data) => onChange(data.checked === true)}
      label={`Compare ${what} against the document`}
    />
  );
}

/**
 * A one-entry-per-line list field.
 *
 * Backs every plain `string[]` the language profile holds. The alternative — a
 * row per term, with an add and a remove button — is right for `terminology`,
 * which carries five flags per rule and so needs a row. A banned-words list
 * carries nothing but the word, and a row per word makes the editor longer than
 * the content it is editing.
 */
function LineListField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
}): React.ReactNode {
  return (
    <Field label={label} hint={hint}>
      <Textarea
        rows={3}
        value={formatTermList(value)}
        onChange={(_event, data) => onChange(parseTermList(data.value))}
      />
    </Field>
  );
}

/**
 * A `left: right` map field.
 *
 * **The error is kept, the text is not.** A malformed line reverts to the last
 * value the schema accepted, because a profile must never hold something the rule
 * cannot read — but the message stays on screen, so the user learns *which* line
 * was wrong instead of watching their typing bounce. The message is local state
 * rather than a prop because it describes the last keystroke, not the profile.
 */
function PairListField({
  label,
  hint,
  value,
  nouns,
  onChange,
}: {
  label: string;
  hint: string;
  value: Record<string, string>;
  nouns: TermNouns;
  onChange: (next: Record<string, string>) => void;
}): React.ReactNode {
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Field
      label={label}
      hint={hint}
      {...(error === null ? {} : { validationMessage: error, validationState: "error" as const })}
    >
      <Textarea
        rows={3}
        value={formatTerminology(value)}
        onChange={(_event, data) => {
          const parsed = parseTerminology(data.value, nouns);
          setError(parsed.error);
          if (parsed.error === null) onChange(parsed.values);
        }}
      />
    </Field>
  );
}

/**
 * A dropdown over a closed set of profile values.
 *
 * The vocabulary is passed rather than derived, because the sentence a user reads
 * is not always the stored value: `parenthesis` is stored as an enum member and
 * shown as “(5) rather than −5”.
 */
function EnumSelect<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (next: T) => void;
}): React.ReactNode {
  const selected = options.find(([id]) => id === value);
  return (
    <Field label={label} {...(hint === undefined ? {} : { hint })}>
      <Dropdown
        value={selected?.[1] ?? value}
        selectedOptions={[value]}
        onOptionSelect={(_event, data) => onChange((data.optionValue ?? value) as T)}
      >
        {options.map(([id, text]) => (
          <Option key={id} value={id}>
            {text}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

/**
 * The same dropdown with a third, unset state.
 *
 * `headingCase` and `requireFirstUseExpansion` are `optional()` in the schema
 * because “the house has not said” is a real answer, distinct from “the house said
 * no”. A two-state control cannot express that, and collapsing three states into two
 * is how an unanswered question comes to read as a yes — which is exactly what
 * `requireFirstUseExpansion` was doing while no rule read it.
 *
 * “Not set” reports `undefined` and the caller *removes* the key rather than
 * writing `undefined`, because `exactOptionalPropertyTypes` treats the two as
 * different values.
 */
function OptionalEnumSelect({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint: string;
  value: string | undefined;
  options: readonly (readonly [string, string])[];
  onChange: (next: string | undefined) => void;
}): React.ReactNode {
  const selected = value === undefined ? undefined : options.find(([id]) => id === value);
  return (
    <Field label={label} hint={hint}>
      <Dropdown
        value={selected?.[1] ?? "Not set"}
        selectedOptions={[value ?? ""]}
        onOptionSelect={(_event, data) =>
          onChange(
            data.optionValue === undefined || data.optionValue === ""
              ? undefined
              : data.optionValue,
          )
        }
      >
        <Option value="">Not set</Option>
        {options.map(([id, text]) => (
          <Option key={id} value={id}>
            {text}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

/**
 * A terminology rule with no replacement.
 *
 * `exactOptionalPropertyTypes` distinguishes an absent field from `undefined`, so
 * "this rule wants no replacement" has to be expressed by omitting the key. A
 * spread with `replacement: undefined` would not type-check, and a rule that
 * parsed with a blank replacement would be one the planner could build a
 * deletion from.
 */
function withoutReplacement(rule: TerminologyRule): TerminologyRule {
  const { replacement: _replacement, ...rest } = rule;
  return rest;
}

/*
 * `nextTermId` and `newTerminologyRule` come from `../terminologyRows` rather
 * than living here, because the bulk-add paste allocates ids from the same
 * sequence and builds rules with the same defaults. Two allocators would
 * eventually hand one id to two rules, and the symptom — a row that quietly
 * edits the wrong rule — would be intermittent and hard to trace.
 */

/**
 * One editable terminology rule.
 *
 * **Why a row per rule rather than a `term: replacement` textarea.** A flat line
 * format can express a substitution and nothing else, so writing it back would
 * have to drop the four other things a rule carries — `wholeWord`, `caseSensitive`,
 * `severity` and its scope. A user who set a mandatory term and reopened the page
 * would find their setting silently reverted to an advisory one. A row shows every
 * field the rule actually has, which is also what makes "give every editable field
 * a reachable control" checkable rather than aspirational.
 *
 * **Why the source is locally held.** `source` cannot be blank, so a half-typed
 * term would make `LanguageConventionProfileSchema.parse` throw inside a keystroke
 * and take the pane down with it. The row keeps the draft text, refuses the commit,
 * and says why; the profile keeps the last value that did parse.
 */
function TerminologyRow({
  rule,
  withReplacement,
  onChange,
  onRemove,
}: {
  rule: TerminologyRule;
  /** A required-term row has nothing to substitute, so it hides the replacement. */
  withReplacement: boolean;
  onChange: (next: TerminologyRule) => boolean;
  onRemove: () => void;
}): React.ReactNode {
  const [source, setSource] = React.useState(rule.source);
  const [replacement, setReplacement] = React.useState(rule.replacement ?? "");
  const [sourceProblem, setSourceProblem] = React.useState<string | null>(null);

  function commitSource(next: string): void {
    setSource(next);
    if (!onChange({ ...rule, source: next })) {
      setSourceProblem("A term cannot be blank.");
      return;
    }
    setSourceProblem(null);
  }

  function commitReplacement(next: string): void {
    setReplacement(next);
    const candidate =
      next.trim().length === 0 ? withoutReplacement(rule) : { ...rule, replacement: next };
    onChange(candidate);
  }

  return (
    <fieldset className="tf-standard-block">
      <legend>{rule.id}</legend>
      <Field
        label="Term"
        {...(sourceProblem === null
          ? {}
          : { validationMessage: sourceProblem, validationState: "error" as const })}
      >
        <Input value={source} onChange={(_event, data) => commitSource(data.value)} />
      </Field>
      {withReplacement ? (
        <Field label="Replacement" hint="Blank means the term is flagged, never rewritten.">
          <Input value={replacement} onChange={(_event, data) => commitReplacement(data.value)} />
        </Field>
      ) : null}
      <Checkbox
        checked={rule.wholeWord}
        onChange={(_event, data) => onChange({ ...rule, wholeWord: data.checked === true })}
        label="Match whole words only"
      />
      <Checkbox
        checked={rule.caseSensitive}
        onChange={(_event, data) => onChange({ ...rule, caseSensitive: data.checked === true })}
        label="Case sensitive"
      />
      <Field label="Severity">
        <Dropdown
          value={rule.severity === "mandatory" ? "Mandatory" : "Advisory"}
          selectedOptions={[rule.severity]}
          onOptionSelect={(_event, data) =>
            onChange({
              ...rule,
              severity: (data.optionValue ?? "advisory") as "mandatory" | "advisory",
            })
          }
        >
          <Option value="advisory">Advisory</Option>
          <Option value="mandatory">Mandatory</Option>
        </Dropdown>
      </Field>
      <Button appearance="transparent" onClick={onRemove}>
        Remove
      </Button>
    </fieldset>
  );
}

/**
 * Every closed vocabulary the language editor offers, named the way a copy-editor
 * would say it out loud.
 *
 * Module-level rather than inline because these are constants of the *product's
 * vocabulary*, not of a render: rebuilding them on every keystroke would allocate
 * a dozen arrays to redraw a dropdown whose options never change. The second half
 * of each pair is an example, because "Space" and "Tight" are only meaningful
 * against a rendered figure.
 */
/*
 * `NonNullable` because the *stored* value may be undefined — the schema's
 * optionality is exactly what "Not set" means — while no individual option is.
 */
type HeadingCase = NonNullable<CapitalisationProfile["headingCase"]>;

const HEADING_CASE_OPTIONS: readonly (readonly [HeadingCase, string])[] = [
  ["sentence", "Sentence case — only the first word"],
  ["title", "Title case — each significant word"],
  ["upper", "UPPER CASE"],
];
/*
 * Encoded as DOM strings rather than as booleans.
 *
 * A `<select className="tf-native">` can only carry strings, so a boolean option list would have to be
 * cast back at every read. Encoding it once here keeps the cast at the single place
 * where the meaning of "true"/"false" is decided.
 */
const FIRST_USE_EXPANSION_OPTIONS: readonly (readonly [string, string])[] = [
  ["true", "Required — expand the first use"],
  ["false", "Not required — the short form may stand alone"],
];
const ABBREVIATION_PUNCTUATION_OPTIONS: readonly (readonly [string, string])[] = [
  ["dotted", "With full stops — e.g., i.e., etc."],
  ["undotted", "Without full stops — eg, ie, etc"],
];
const TIME_SPACING_OPTIONS: readonly (readonly [string, string])[] = [
  ["space", "Space — 9 pm"],
  ["tight", "Tight — 9pm"],
];
const TIME_MERIDIEM_CASE_OPTIONS: readonly (readonly [string, string])[] = [
  ["lower", "Lower case — 9 pm"],
  ["upper", "Upper case — 9 PM"],
];
const TIME_FORMAT_OPTIONS: readonly (readonly [string, string])[] = [
  ["12", "12-hour — 9 pm"],
  ["24", "24-hour — 21:00"],
];
const PERCENTAGE_SPACING_OPTIONS: readonly (readonly [
  NumberProfile["percentageSpacing"],
  string,
])[] = [
  ["space", "Space — 50 %"],
  ["tight", "Tight — 50%"],
];
const NEGATIVE_NUMBER_OPTIONS: readonly (readonly [NumberProfile["negativeNumber"], string])[] = [
  ["minus", "Minus sign — -5"],
  ["parenthesis", "Parentheses — (5)"],
];
const RANGE_STYLE_OPTIONS: readonly (readonly [NumberProfile["rangeStyle"], string])[] = [
  ["enDash", "En dash — 5–10"],
  ["hyphen", "Hyphen — 5-10"],
  ["to", "The word to — 5 to 10"],
];
const CURRENCY_REPRESENTATION_OPTIONS: readonly (readonly [
  CurrencyProfile["representation"],
  string,
])[] = [
  ["symbol", "Symbol — £100"],
  ["code", "Code — GBP 100"],
];
const CURRENCY_SPACING_OPTIONS: readonly (readonly [CurrencyProfile["symbolSpacing"], string])[] = [
  ["space", "Space — £ 100"],
  ["tight", "Tight — £100"],
];
const CURRENCY_MAGNITUDE_OPTIONS: readonly (readonly [CurrencyProfile["magnitude"], string])[] = [
  ["full", "In full — 4,200,000"],
  ["thousands", "Abbreviated — 4.2k"],
  ["millions", "Abbreviated — 4.2m"],
];
const UNIT_VALUE_SPACING_OPTIONS: readonly (readonly [UnitProfile["valueSpacing"], string])[] = [
  ["space", "Space — 10 kg"],
  ["tight", "Tight — 10kg"],
];
const UNIT_CAPITALISATION_OPTIONS: readonly (readonly [UnitProfile["capitalisation"], string])[] = [
  ["lower", "Lower case — 10 kg"],
  ["asWritten", "As written — 10 KG left as the author wrote it"],
];

/** The date shapes the rule can recognise, offered as the id the rule compares. */
const DATE_SHAPE_OPTIONS: readonly (readonly [string, string])[] = DATE_SHAPE_IDS.map((id) => [
  id,
  DATE_SHAPE_LABELS[id],
]);

export default function DeterministicStyleSections({
  profile,
  onChange,
  capabilities,
}: DeterministicStyleSectionsProps): React.ReactNode {
  const patchLanguage = (values: Record<string, unknown>): void =>
    onChange(
      set(
        profile,
        "language",
        LanguageConventionProfileSchema.parse({ ...profile.language, ...values }),
      ),
    );
  /*
   * `patchTypography` used not to exist, and the comment explaining why is worth
   * keeping in its new form.
   *
   * It read: every typography setting already has a named control in the
   * Typography panel, so a second editor here would give the user two places to
   * change one setting. That reasoning was right and is now spent — the panel is
   * the thing that moves here, so this section becomes the single owner (D-1).
   * The constraint it described is the reason this section has controls at all.
   *
   * It commits through the schema rather than writing the raw object, for the
   * same reason every other patcher below does: a value that does not parse must
   * never reach the profile. Typography has no half-typed free text, so a plain
   * `parse` (not `safeParse`) is enough — there is no keystroke to survive.
   */
  const patchTypography = (values: Record<string, unknown>): void =>
    onChange(
      set(profile, "typography", TypographyRulesSchema.parse({ ...profile.typography, ...values })),
    );

  /*
   * A commit that is allowed to fail.
   *
   * `patchLanguage` throws by design: a value that does not parse must never be
   * written. A terminology row is mid-keystroke, though, and "color" passing
   * while "" does not is normal rather than exceptional — so a row that cannot
   * parse reports the problem and leaves the profile alone. Dropping the commit
   * is the whole point: the alternative is a pane that unmounts itself because
   * somebody pressed backspace.
   */
  const tryPatchLanguage = (values: Record<string, unknown>): boolean => {
    const parsed = LanguageConventionProfileSchema.safeParse({ ...profile.language, ...values });
    if (!parsed.success) return false;
    onChange(set(profile, "language", parsed.data));
    return true;
  };

  /*
   * One patcher per language subsection, so every editor commits through the
   * schema that owns its field.
   *
   * `patchLanguage` alone would take a raw object, and a raw object is how a
   * half-built subsection reaches the profile: `{ numbers: { percentageSpacing } }`
   * merges over the stored numbers and silently discards everything else in the
   * subsection. Parsing the subsection first means a bad edit throws where it can
   * still be reported, and a good one lands complete.
   */
  const capitalisation = profile.language.capitalisation;
  const patchCapitalisation = (values: Record<string, unknown>): void =>
    patchLanguage({
      capitalisation: CapitalisationProfileSchema.parse({ ...capitalisation, ...values }),
    });

  const abbreviations = profile.language.abbreviations;
  const patchAbbreviations = (values: Record<string, unknown>): void =>
    patchLanguage({
      abbreviations: AbbreviationProfileSchema.parse({ ...abbreviations, ...values }),
    });

  const numbers = profile.language.numbers;
  const patchNumbers = (values: Record<string, unknown>): void =>
    patchLanguage({ numbers: NumberProfileSchema.parse({ ...numbers, ...values }) });

  const dates = profile.language.dates;
  const patchDates = (values: Record<string, unknown>): void =>
    patchLanguage({ dates: DateProfileSchema.parse({ ...dates, ...values }) });

  const currency = profile.language.currency;
  const patchCurrency = (values: Record<string, unknown>): void =>
    patchLanguage({ currency: CurrencyProfileSchema.parse({ ...currency, ...values }) });

  const units = profile.language.units;
  const patchUnits = (values: Record<string, unknown>): void =>
    patchLanguage({ units: UnitProfileSchema.parse({ ...units, ...values }) });

  /*
   * Read once, like every other subsection above.
   *
   * Not merely a shorthand: the eight controls below each commit through
   * `patchTypography`, which parses the *whole* rules object. Reading
   * `profile.typography.x` inline at each site would be correct today and wrong
   * the moment two controls could commit in the same render — and the mismatch
   * would surface as one dropdown silently reverting the other's change.
   */
  const typography = profile.typography;

  /*
   * The settings whose third state is "the house has not said".
   *
   * The key is *removed* rather than set to `undefined`, because
   * `exactOptionalPropertyTypes` treats an absent optional property and one
   * explicitly set to `undefined` as different, and the second is not what the
   * schema means by "not configured".
   */
  const setHeadingCase = (next: CapitalisationProfile["headingCase"]): void => {
    if (next !== undefined) {
      patchCapitalisation({ headingCase: next });
      return;
    }
    const { headingCase: _unset, ...rest } = capitalisation;
    patchLanguage({ capitalisation: rest });
  };

  const setFirstUseExpansion = (next: AbbreviationProfile["requireFirstUseExpansion"]): void => {
    if (next !== undefined) {
      patchAbbreviations({ requireFirstUseExpansion: next });
      return;
    }
    const { requireFirstUseExpansion: _unset, ...rest } = abbreviations;
    patchLanguage({ abbreviations: rest });
  };

  const setPunctuation = (next: AbbreviationProfile["punctuation"]): void => {
    if (next !== undefined) {
      patchAbbreviations({ punctuation: next });
      return;
    }
    const { punctuation: _unset, ...rest } = abbreviations;
    patchLanguage({ abbreviations: rest });
  };

  const time = profile.language.time;
  const patchTime = (values: Record<string, unknown>): void =>
    patchLanguage({ time: TimeProfileSchema.parse({ ...time, ...values }) });
  /** Remove one unset time setting rather than writing `undefined` into it. */
  const clearTime = (key: "spacing" | "meridiemCase" | "format"): void => {
    const { [key]: _dropped, ...rest } = time;
    patchLanguage({ time: TimeProfileSchema.parse(rest) });
  };

  /*
   * Blank means "never", not zero.
   *
   * `numberWordThreshold` is `null` for never, and `0` would mean "spell out every
   * number" — a rule no profile has chosen. An empty input has to produce the
   * first, or clearing the box would silently turn a house that spells out "ten"
   * into one that spells out everything.
   */
  const setNumberWordThreshold = (raw: string): void =>
    patchNumbers({ numberWordThreshold: numberOrUndefined(raw) ?? null });

  const patchDateFormat = (index: number, changes: Record<string, unknown>): void =>
    patchDates({
      formats: dates.formats.map((format, position) =>
        position === index ? { ...format, ...changes } : format,
      ),
    });

  /*
   * Mark one format preferred and every other one not.
   *
   * The rule takes the *first* format flagged `preferred`, so two of them is not a
   * richer standard — it is an answer that depends on the order of an array the
   * user never sees ordered. Exactly one may be preferred.
   */
  const preferDateFormat = (index: number): void =>
    patchDates({
      formats: dates.formats.map((format, position) => ({
        ...format,
        preferred: position === index,
      })),
    });

  const removeDateFormat = (index: number): void =>
    patchDates({ formats: dates.formats.filter((_format, position) => position !== index) });

  const addDateFormat = (): void => {
    const fallback = LOCALE_DATE_SHAPES[profile.language.locale];
    patchDates({
      formats: [
        ...dates.formats,
        {
          id: fallback.id,
          format: fallback.format,
          // The first row added becomes the preferred one. A house that has added a
          // format and marked nothing preferred has expressed no preference, and the
          // locale fallback would then be doing the work under a borrowed name.
          preferred: dates.formats.length === 0,
        },
      ],
    });
  };

  const patchFormatting = (values: Record<string, unknown>): void =>
    onChange(
      set(
        profile,
        "formatting",
        DocumentFormattingProfileSchema.parse({ ...profile.formatting, ...values }),
      ),
    );
  const patchStructure = (values: Record<string, unknown>): void =>
    onChange(
      set(
        profile,
        "structure",
        DocumentStructureProfileSchema.parse({ ...profile.structure, ...values }),
      ),
    );

  /*
   * The named-style and heading standards, and why they need controls.
   *
   * `formatting.titleStyle`, `subtitleStyle`, `captions` and `headings.1–9` are
   * read by the analyzer — a Title paragraph is compared against `titleStyle`,
   * an H2 against `headings.2` — and the registry counts them as wired because
   * the rule reads them. But nothing in the pane could set them, so in the
   * running product they were always absent and the comparison never ran. That
   * is the §11 defect in the direction the registry audit cannot see: a rule
   * reading a setting the user cannot reach.
   *
   * A blank field removes the standard rather than writing an empty style name,
   * because `ParagraphStyleStandardSchema.styleName` is `min(1)` and "no
   * standard for this kind" is a real answer distinct from "a standard named ''".
   */
  const patchNamedStyle = (
    key: "titleStyle" | "subtitleStyle" | "captions",
    next: string,
  ): void => {
    const trimmed = next.trim();
    patchFormatting({ [key]: trimmed === "" ? undefined : { styleName: trimmed } });
  };

  const patchHeadingStyle = (level: (typeof HEADING_LEVELS)[number], next: string): void => {
    const trimmed = next.trim();
    patchFormatting({
      headings: {
        ...profile.formatting.headings,
        [level]: trimmed === "" ? undefined : { styleName: trimmed },
      },
    });
  };

  /*
   * The four structural standards, and the editors that make them reachable.
   *
   * **Why these controls exist at all.** `formatting.lists`, `formatting.tables`,
   * `formatting.headersFooters` and `formatting.page` were declared in the
   * profile schema, read by the analyzer, and wired to registered rules — so the
   * §11 audit reported every one of them as covered. But nothing in the pane
   * could set them, so in the running product they were always at their schema
   * defaults: `supported: false`, no style name. The table, header/footer and
   * page-setup checks could therefore never produce a finding, no matter what a
   * user did. That is the §11 defect in its other direction — a rule reading a
   * setting the user cannot reach — and it is invisible to the registry audit,
   * which can only see that the rule reads the field.
   */
  const lists = profile.formatting.lists;
  const patchLists = (values: Record<string, unknown>): void =>
    patchFormatting({ lists: ListFormattingStandardSchema.parse({ ...lists, ...values }) });

  const tables = profile.formatting.tables;
  const patchTables = (values: Record<string, unknown>): void =>
    patchFormatting({ tables: TableFormattingStandardSchema.parse({ ...tables, ...values }) });

  const headersFooters = profile.formatting.headersFooters;
  const patchHeadersFooters = (values: Record<string, unknown>): void =>
    patchFormatting({
      headersFooters: HeaderFooterStandardSchema.parse({ ...headersFooters, ...values }),
    });

  const page = profile.formatting.page;
  const patchPage = (values: Record<string, unknown>): void =>
    patchFormatting({ page: PageStandardSchema.parse({ ...page, ...values }) });

  /*
   * Which of the standards this host cannot read, per standard.
   *
   * `null` capabilities mean the probe has not answered, and a claim about the
   * host nobody has made is worse than no claim, so an unprobed host produces an
   * empty list and the section carries no marking at all.
   */
  /*
   * Derived, never authored. The list of standards this host cannot read comes
   * from the same `structuralStandards` derivation the analyzer gates on, so the
   * note under the section and the check that actually runs cannot disagree — a
   * second list of capability flags in this file was the drift risk. `null`
   * capabilities means the probe has not answered, which is a third state and
   * marks nothing rather than marking everything.
   */
  const uncheckedStandards = familiesNotEnabled(capabilities).map((family) => ({
    label: STRUCTURAL_STANDARD_LABELS[family].label,
    reason: STRUCTURAL_STANDARD_LABELS[family].reason,
  }));

  return (
    <div aria-label="Deterministic style sections">
      <ProfileSection
        id="language"
        title="Language"
        summary="Terminology, capitalisation, abbreviations, numbers, dates, times, currency, units, and the list and delimiter conventions this house writes in."
        supported={capabilities === null ? null : true}
        defaultOpen
      >
        <ProfileSubsection
          id="language-terminology"
          title="Terminology"
          summary="The words this house spells one way, and the words it will not use."
          defaultOpen
        >
          {/*
           * Terminology lives here, and this is the only place it is authored.
           *
           * It used to be on the *governance* policy page, which was the wrong
           * record twice over: governance governs protection and editability, and two
           * of these three fields were read by nothing at all. Preferred terms,
           * banned terms and required terms are house wording — a deterministic
           * standard — so they are authored beside the rules that consume them.
           */}
          <h4 className="tf-subheading">Preferred terminology</h4>
          <p className="tf-sub">
            Words the house always spells one way. A replacement is offered; accepting it is the
            user's decision, never automatic.
          </p>
          {profile.language.terminology.map((rule) => (
            <TerminologyRow
              key={rule.id}
              rule={rule}
              withReplacement
              onChange={(next) =>
                tryPatchLanguage({
                  terminology: profile.language.terminology.map((entry) =>
                    entry.id === next.id ? next : entry,
                  ),
                })
              }
              onRemove={() =>
                tryPatchLanguage({
                  terminology: profile.language.terminology.filter((entry) => entry.id !== rule.id),
                })
              }
            />
          ))}
          <Button
            appearance="transparent"
            onClick={() =>
              tryPatchLanguage({
                terminology: [
                  ...profile.language.terminology,
                  /*
                   * The shared factory, so this button and the bulk paste cannot
                   * drift into creating different kinds of rule. It used to spell
                   * the defaults out here; the paste would then have had to
                   * repeat them, and the two would eventually disagree.
                   */
                  newTerminologyRule(nextTermId(profile.language.terminology), "term", "term"),
                ],
              })
            }
          >
            Add preferred term
          </Button>

          <Button
            appearance="transparent"
            onClick={() => {
              /*
               * The house-editable seed (A1, A2). Wordiness and redundancy are
               * Microsoft *Editor* refinements rather than baseline Word proofing,
               * so they are offered as ordinary `language.terminology` rows the
               * house then edits or deletes — not as a built-in pack the registry
               * cannot declare and the profile audit cannot see.
               *
               * On request rather than written into every profile: a schema
               * default would be paid once per retained revision snapshot and
               * pushed the persisted-state budget past its bound. Appended by
               * `source`, so a house that already carries one of these phrases —
               * or clicks twice — does not get a duplicate row.
               */
              const existing = new Set(
                profile.language.terminology.map((entry) => entry.source.toLowerCase()),
              );
              const additions = TERMINOLOGY_SEED.filter(
                (seed) => !existing.has(seed.source.toLowerCase()),
              );
              if (additions.length === 0) return;
              tryPatchLanguage({
                terminology: [...profile.language.terminology, ...additions],
              });
            }}
          >
            Add the wordiness and redundancy list
          </Button>

          <TerminologyBulkAdd
            id="preferred-terminology-bulk"
            existing={profile.language.terminology}
            onAdd={(rules) =>
              tryPatchLanguage({
                terminology: [...profile.language.terminology, ...rules],
              })
            }
          />

          {/*
           * The heading is the control's name, so it is wired to it explicitly.
           *
           * This textarea had no accessible name at all — a heading above it is a
           * visual grouping, not a label, and a screen reader announcing "edit text,
           * blank" is a user with no idea which list they are typing into.
           */}
          <h4 className="tf-subheading" id="tf-banned-terms-heading">
            Banned terms
          </h4>
          <p className="tf-sub" id="tf-banned-terms-hint">
            One per line. Flagged, never rewritten.
          </p>
          <Textarea
            aria-labelledby="tf-banned-terms-heading"
            aria-describedby="tf-banned-terms-hint"
            rows={4}
            value={formatTermList(profile.language.bannedTerms)}
            onChange={(_event, data) =>
              tryPatchLanguage({ bannedTerms: parseTermList(data.value) })
            }
          />

          <h4 className="tf-subheading">Required terms</h4>
          <p className="tf-sub">
            Words that must appear somewhere in the document. Reported when absent; never inserted
            automatically.
          </p>
          {profile.language.requiredTerms.map((rule) => (
            <TerminologyRow
              key={rule.id}
              rule={rule}
              withReplacement={false}
              onChange={(next) =>
                tryPatchLanguage({
                  requiredTerms: profile.language.requiredTerms.map((entry) =>
                    entry.id === next.id ? next : entry,
                  ),
                })
              }
              onRemove={() =>
                tryPatchLanguage({
                  requiredTerms: profile.language.requiredTerms.filter(
                    (entry) => entry.id !== rule.id,
                  ),
                })
              }
            />
          ))}
          <Button
            appearance="transparent"
            onClick={() =>
              tryPatchLanguage({
                requiredTerms: [
                  ...profile.language.requiredTerms,
                  {
                    id: nextTermId(profile.language.requiredTerms),
                    source: "term",
                    caseSensitive: false,
                    wholeWord: true,
                    severity: "advisory",
                    scope: {},
                  },
                ],
              })
            }
          >
            Add required term
          </Button>

          {/*
           * A dropdown, because the locale is now *enforced* (D5).
           *
           * It was a free-text box labelled "recorded, not enforced" — an honest
           * label on a control that changed nothing. It now supplies the default
           * numeric date shape, and a closed set is what makes that possible: a
           * typo in a free-text field would parse cleanly and then match no rule,
           * which is the ND-13 failure wearing a different hat.
           */}
          <Field
            label="Locale"
            hint="Sets the default numeric date shape. A preferred date format set elsewhere always wins."
          >
            <Dropdown
              value={`${profile.language.locale} — ${LOCALE_DATE_SHAPES[profile.language.locale].format}`}
              selectedOptions={[profile.language.locale]}
              onOptionSelect={(_event, data) => {
                if (data.optionValue !== undefined) tryPatchLanguage({ locale: data.optionValue });
              }}
            >
              {LOCALE_OPTIONS.map((locale) => (
                <Option
                  key={locale}
                  value={locale}
                  text={`${locale} — ${LOCALE_DATE_SHAPES[locale].format}`}
                >
                  {locale} — {LOCALE_DATE_SHAPES[locale].format}
                </Option>
              ))}
            </Dropdown>
          </Field>
          {/*
           * Every language field, with a control.
           *
           * There was a sentence here saying these conventions were set in the House
           * style panel. It was false in four directions: that panel holds terminology,
           * banned terms and title-case words, and
           * abbreviations, numbers, dates, currency and units had no control *anywhere*
           * in the product. Every rule in those subsections was therefore reading a
           * field no user could reach, so in the running product they all sat at their
           * schema defaults and none of them could fire — including the units-symbol
           * and locale behaviour D4 and D5 just added.
           *
           * The registry audit cannot see this. It can see that a rule *reads* a
           * field; it can never see that a control *writes* one. Which is why the fix
           * is the controls below and not a rewording — and why the sentence had to go
           * either way.
           */}
        </ProfileSubsection>

        <ProfileSubsection
          id="language-capitalisation"
          title="Capitalisation"
          summary="Proper nouns, words that must never be capitalised, and heading case."
        >
          <fieldset className="tf-standard-block">
            <legend>Capitalisation</legend>
            <LineListField
              label="Proper nouns (one per line)"
              hint="Always written with a capital letter. Enter a word here and a report will look for it in lower case."
              value={capitalisation.properNouns}
              onChange={(next) => patchCapitalisation({ properNouns: next })}
            />
            <LineListField
              label="Words that must never be capitalised (one per line)"
              hint="Common nouns this house writes in lower case, such as “programme”."
              value={capitalisation.prohibitedCapitalised}
              onChange={(next) => patchCapitalisation({ prohibitedCapitalised: next })}
            />
            <OptionalEnumSelect
              label="Heading case"
              hint="Left unset, headings are not checked at all — which is a different answer from choosing sentence case. A heading is recognised by its paragraph style, so this check does nothing on a non-English Word, where the style is named “Überschrift” rather than “Heading”."
              value={capitalisation.headingCase}
              options={HEADING_CASE_OPTIONS}
              onChange={(next) => setHeadingCase(next as HeadingCase | undefined)}
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-abbreviations"
          title="Abbreviations"
          summary="The short forms this house allows, and the long forms they stand for."
        >
          <fieldset className="tf-standard-block">
            <legend>Abbreviations</legend>
            <PairListField
              label="Approved abbreviations (one “short form: long form” per line)"
              hint="The short forms this house permits, and the expansion each one stands for."
              value={abbreviations.approved}
              nouns={{ subject: "Approved abbreviation", left: "short form", right: "long form" }}
              onChange={(next) => patchAbbreviations({ approved: next })}
            />
            <OptionalEnumSelect
              label="Expansion on first use"
              hint="Left unset, the first use is not checked at all — which is a different answer from deciding it is not required."
              value={
                abbreviations.requireFirstUseExpansion === undefined
                  ? undefined
                  : abbreviations.requireFirstUseExpansion
                    ? "true"
                    : "false"
              }
              options={FIRST_USE_EXPANSION_OPTIONS}
              onChange={(next) =>
                setFirstUseExpansion(next === undefined ? undefined : next === "true")
              }
            />
            <PairListField
              label="Preferred short form (one “long form: short form” per line)"
              hint="Where the running text should use the short form. The long form is still required once, on first use, if you have asked for an expansion."
              value={abbreviations.preferredExpanded}
              nouns={{ subject: "Preferred short form", left: "long form", right: "short form" }}
              onChange={(next) => patchAbbreviations({ preferredExpanded: next })}
            />
            <LineListField
              label="Forms that must never appear (one per line)"
              hint="Short or long forms this house does not use at all."
              value={abbreviations.prohibitedVariants}
              onChange={(next) => patchAbbreviations({ prohibitedVariants: next })}
            />
            <OptionalEnumSelect
              label="Full stops in abbreviations"
              hint="Whether e.g./i.e./etc. carry their full stops. Left unset, the Latin abbreviations are not checked at all — a different answer from choosing one of these forms."
              value={abbreviations.punctuation}
              options={ABBREVIATION_PUNCTUATION_OPTIONS}
              onChange={(next) =>
                setPunctuation(next === "dotted" || next === "undotted" ? next : undefined)
              }
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-numbers"
          title="Numbers"
          summary="Digit grouping, decimal marks, percentages and ranges."
        >
          <fieldset className="tf-standard-block">
            <legend>Numbers</legend>
            <EnumSelect
              label="Percent sign"
              hint="Whether a percentage carries a space before the sign."
              value={numbers.percentageSpacing}
              options={PERCENTAGE_SPACING_OPTIONS}
              onChange={(next) => patchNumbers({ percentageSpacing: next })}
            />
            <Field
              label="Spell out numbers up to"
              hint="Left blank, numbers are never spelled out. This is reported only — rewriting “10” as “ten” changes the author’s prose, so no correction is offered."
            >
              <Input
                type="number"
                min={0}
                max={999}
                value={
                  numbers.numberWordThreshold === undefined
                    ? ""
                    : String(numbers.numberWordThreshold)
                }
                onChange={(_event, data) => setNumberWordThreshold(data.value)}
              />
            </Field>
            <EnumSelect
              label="Negative numbers"
              hint="How a negative figure is written."
              value={numbers.negativeNumber}
              options={NEGATIVE_NUMBER_OPTIONS}
              onChange={(next) => patchNumbers({ negativeNumber: next })}
            />
            <EnumSelect
              label="Ranges"
              hint="What joins the two ends of a range."
              value={numbers.rangeStyle}
              options={RANGE_STYLE_OPTIONS}
              onChange={(next) => patchNumbers({ rangeStyle: next })}
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-dates"
          title="Dates"
          summary="The date formats this house accepts, and their order."
        >
          <fieldset className="tf-standard-block">
            <legend>Dates</legend>
            {dates.formats.map((format, index) => (
              <fieldset className="tf-standard-block" key={`date-format-${index}`}>
                <legend>{`Date format ${index + 1}`}</legend>
                {/*
                 * Ids are derived from the row index rather than generated by a hook,
                 * because a hook cannot be called inside this `map`. `useId` would be
                 * the usual answer and would be wrong here.
                 */}
                <Field
                  label="Shape"
                  hint="The shape the rule recognises in the document. “unrecognised” is not offered: a profile cannot prefer a shape the tool cannot read."
                >
                  <Dropdown
                    value={DATE_SHAPE_OPTIONS.find(([id]) => id === format.id)?.[1] ?? format.id}
                    selectedOptions={[format.id]}
                    onOptionSelect={(_event, data) => {
                      if (data.optionValue !== undefined)
                        patchDateFormat(index, { id: data.optionValue });
                    }}
                  >
                    {DATE_SHAPE_OPTIONS.map(([id, text]) => (
                      <Option key={id} value={id} text={text}>
                        {text}
                      </Option>
                    ))}
                  </Dropdown>
                </Field>
                <Field label="Written as" hint="For your reference, e.g. DD/MM/YYYY.">
                  <Input
                    value={format.format}
                    onChange={(_event, data) => patchDateFormat(index, { format: data.value })}
                  />
                </Field>
                <Radio
                  name="tf-preferred-date-format"
                  checked={format.preferred}
                  onChange={() => preferDateFormat(index)}
                  label="This is the shape new dates should be written in"
                />
                <Button appearance="transparent" onClick={() => removeDateFormat(index)}>
                  Remove
                </Button>
              </fieldset>
            ))}
            <Button appearance="transparent" onClick={addDateFormat}>
              Add date format
            </Button>
            <Checkbox
              checked={dates.requireUnambiguous}
              onChange={(_event, data) => patchDates({ requireUnambiguous: data.checked === true })}
              label="Refuse a date written in a shape that could be read two ways"
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-currency"
          title="Currency"
          summary="How amounts are written, and the magnitude words that follow them."
        >
          <fieldset className="tf-standard-block">
            <legend>Currency</legend>
            <EnumSelect
              label="Amounts are written with"
              hint="A symbol, or a three-letter code."
              value={currency.representation}
              options={CURRENCY_REPRESENTATION_OPTIONS}
              onChange={(next) => patchCurrency({ representation: next })}
            />
            <EnumSelect
              label="Between the symbol and the amount"
              value={currency.symbolSpacing}
              options={CURRENCY_SPACING_OPTIONS}
              onChange={(next) => patchCurrency({ symbolSpacing: next })}
            />
            {/*
             * No thousands or decimal separator control here, deliberately.
             *
             * `typography` owns both document-wide, and a second control for the same
             * characters is the two-owners defect ND-2 describes — a house that set
             * `£1,000` here and `1,000` there would get two findings over one comma,
             * and the planner would be entitled to refuse the whole plan. They are set
             * in the Typography panel.
             */}
            <EnumSelect
              label="How large amounts are written"
              hint="Stored as the house’s house rule. Abbreviating a figure changes what it says, so it is reported and never corrected."
              value={currency.magnitude}
              options={CURRENCY_MAGNITUDE_OPTIONS}
              onChange={(next) => patchCurrency({ magnitude: next })}
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-units"
          title="Units"
          summary="The symbols this house prints, and the spellings it will not use."
        >
          <fieldset className="tf-standard-block">
            <legend>Units</legend>
            <EnumSelect
              label="Between the value and the unit"
              value={units.valueSpacing}
              options={UNIT_VALUE_SPACING_OPTIONS}
              onChange={(next) => patchUnits({ valueSpacing: next })}
            />
            <EnumSelect
              label="Unit symbols are written in"
              value={units.capitalisation}
              options={UNIT_CAPITALISATION_OPTIONS}
              onChange={(next) => patchUnits({ capitalisation: next })}
            />
            <PairListField
              label="Preferred symbol (one “unit name: symbol” per line)"
              hint="The named unit is what the rule looks for; the symbol is what it wants in its place."
              value={units.symbols}
              nouns={{ subject: "Preferred symbol", left: "unit name", right: "symbol" }}
              onChange={(next) => patchUnits({ symbols: next })}
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-time"
          title="Time"
          summary="How a time of day is written: spacing, the case of the am/pm marker, and the clock."
        >
          <fieldset className="tf-standard-block">
            <legend>Time</legend>
            <OptionalEnumSelect
              label="Between the time and its am/pm marker"
              hint="Left unset, the spacing around an am/pm marker is not checked at all."
              value={time.spacing}
              options={TIME_SPACING_OPTIONS}
              onChange={(next) =>
                next === "space" || next === "tight"
                  ? patchTime({ spacing: next })
                  : clearTime("spacing")
              }
            />
            <OptionalEnumSelect
              label="Case of the am/pm marker"
              hint="Left unset, the marker's case is not checked at all."
              value={time.meridiemCase}
              options={TIME_MERIDIEM_CASE_OPTIONS}
              onChange={(next) =>
                next === "lower" || next === "upper"
                  ? patchTime({ meridiemCase: next })
                  : clearTime("meridiemCase")
              }
            />
            <OptionalEnumSelect
              label="Clock convention"
              hint="Reported only — ToneForge never rewrites a time between the 12- and 24-hour clock, because that decides which half of the day it is in."
              value={time.format}
              options={TIME_FORMAT_OPTIONS}
              onChange={(next) =>
                next === "12" || next === "24" ? patchTime({ format: next }) : clearTime("format")
              }
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-lists"
          title="List consistency"
          summary="Whether the items of one list must agree on their opening capitalisation and their end punctuation."
        >
          <fieldset className="tf-standard-block">
            <legend>List consistency</legend>
            <p className="tf-sub">
              The majority convention across a list is taken as the standard, and an item that
              deviates is reported — never rewritten. Left off, no list item is examined.
            </p>
            <Checkbox
              checked={profile.language.lists}
              onChange={(_event, data) => patchLanguage({ lists: data.checked === true })}
              label="Check that the items of one list agree"
            />
          </fieldset>
        </ProfileSubsection>

        <ProfileSubsection
          id="language-delimiters"
          title="Delimiter pairing"
          summary="Whether a paragraph's quotes and brackets must pair up."
        >
          <fieldset className="tf-standard-block">
            <legend>Delimiter pairing</legend>
            <p className="tf-sub">
              An odd number of double quotes or brackets in one paragraph means one is unclosed.
              Which one is missing is your decision, so the finding is reported and never rewritten.
              The quote style set under Typography decides which glyph is counted.
            </p>
            <Checkbox
              checked={profile.language.delimiterPairing}
              onChange={(_event, data) =>
                patchLanguage({ delimiterPairing: data.checked === true })
              }
              label="Report quotes and brackets that do not pair up"
            />
          </fieldset>
        </ProfileSubsection>

        <p className="tf-sub">
          Typography — dashes, quotes, ellipsis and the spacing conventions — is set in the
          Typography section below. Every other convention this section governs has a control on
          this page.
        </p>
      </ProfileSection>

      <ProfileSection
        id="typography"
        title="Typography"
        summary="Dashes, quotes, ellipses, and the whitespace and spacing conventions this house prints in."
        supported={capabilities === null ? null : true}
      >
        {/*
         * The controls that used to live in a second panel further down the page.
         *
         * They were there and not here because this section was written as a
         * summary — a Typography heading whose entire body pointed at another
         * panel to say where its own settings were. That is D-1: two headings,
         * one meaning, and a reader left to work out which owns the setting.
         * Bringing them here makes this section the single owner, which is the
         * same principle Phase 2 applied to the schema and Stage B to terminology.
         *
         * `EnumSelect`, not the Fluent `Dropdown` the old panel used. Every other
         * dropdown on this page is an `EnumSelect`, so using Fluent here would
         * make Typography the one section that looks different — the exact
         * complaint that started this. Migrating the page to Fluent is a separate
         * pass that has to move *everything* at once for the same reason.
         */}
        <ProfileSubsection id="typography-dashes" title="Dashes">
          <EnumSelect
            label="Em dash"
            value={typography.emDash}
            options={[
              ["em", "Em dash (—)"],
              ["hyphen", "Double hyphen (-- )"],
            ]}
            onChange={(next) => patchTypography({ emDash: next })}
          />
          <EnumSelect
            label="En dash spacing"
            hint="Whether an en dash takes a space on either side."
            value={typography.enDashSpacing}
            options={[
              ["spaced", "Spaced"],
              ["tight", "Tight"],
            ]}
            onChange={(next) => patchTypography({ enDashSpacing: next })}
          />
        </ProfileSubsection>

        <ProfileSubsection id="typography-quotes" title="Quotes" defaultOpen>
          <EnumSelect
            label="Double quotes"
            value={typography.doubleQuotes}
            options={[
              ["curly", "Curly"],
              ["straight", "Straight"],
            ]}
            onChange={(next) => patchTypography({ doubleQuotes: next })}
          />
          <EnumSelect
            label="Single quotes"
            value={typography.singleQuotes}
            options={[
              ["curly", "Curly"],
              ["straight", "Straight"],
            ]}
            onChange={(next) => patchTypography({ singleQuotes: next })}
          />
          <EnumSelect
            label="Apostrophes"
            value={typography.apostrophes}
            options={[
              ["curly", "Curly"],
              ["straight", "Straight"],
            ]}
            onChange={(next) => patchTypography({ apostrophes: next })}
          />
        </ProfileSubsection>

        <ProfileSubsection id="typography-ellipsis" title="Ellipsis">
          <EnumSelect
            label="Ellipsis"
            value={typography.ellipsis}
            options={[
              ["ellipsis", "Single character (…)"],
              ["three-dots", "Three dots (...)"],
              ["spaced-dots", "Spaced dots (. . .)"],
            ]}
            onChange={(next) => patchTypography({ ellipsis: next })}
          />
        </ProfileSubsection>

        {/*
         * The decimal and thousands separators belong here, not under
         * Language → Numbers. They are declared only in `typography`, and the
         * language numbers schema deliberately carries no separator fields —
         * moving them the other way is the two-owners defect D2 was opened for,
         * and it is why this group is named for what it holds rather than
         * dropped into the section that looks similar.
         */}
        <ProfileSubsection
          id="typography-separators"
          title="Numbers and separators"
          summary="How figures are grouped and where the decimal mark goes."
        >
          <EnumSelect
            label="Decimal separator"
            value={typography.decimalSeparator}
            options={[
              ["dot", "Dot"],
              ["comma", "Comma"],
            ]}
            onChange={(next) => patchTypography({ decimalSeparator: next })}
          />
          <EnumSelect
            label="Thousands separator"
            value={typography.thousandsSeparator}
            options={[
              ["none", "None"],
              ["space", "Space"],
              ["comma", "Comma"],
            ]}
            onChange={(next) => patchTypography({ thousandsSeparator: next })}
          />
        </ProfileSubsection>

        {/*
         * The whitespace and spacing conventions.
         *
         * The section summary has promised these since the section was written —
         * "dashes, quotes, ellipses, and the whitespace and spacing conventions" —
         * and eight of the sixteen typography fields had no control anywhere in
         * the pane, so the sentence described settings a user could not reach.
         * Every one is read by `typography.ts` and produces a finding, so this is
         * the same defect as D-1 at smaller scale: a field that exists, is read,
         * and cannot be set.
         */}
        <ProfileSubsection
          id="typography-spacing"
          title="Whitespace and spacing"
          summary="Runs of spaces, tabs, non-breaking spaces, and how symbols are spaced."
        >
          <fieldset className="tf-standard-block">
            <legend>Whitespace</legend>
            <CompareToggle
              what="runs of spaces"
              checked={typography.normaliseWhitespace}
              onChange={(next) => patchTypography({ normaliseWhitespace: next })}
            />
            <CompareToggle
              what="tabs"
              checked={typography.flagTabs}
              onChange={(next) => patchTypography({ flagTabs: next })}
            />
            <EnumSelect
              label="A non-breaking space is"
              hint="Preserving is how a house style keeps “10 kg” together."
              value={typography.nonBreakingSpace}
              options={[
                ["flag", "Flagged as a deviation"],
                ["preserve", "Preserved"],
              ]}
              onChange={(next) => patchTypography({ nonBreakingSpace: next })}
            />
          </fieldset>
          <fieldset className="tf-standard-block">
            <legend>Spacing</legend>
            <EnumSelect
              label="Around a solidus"
              hint="None means this house has no opinion and the rule does not run."
              value={typography.slashSpacing}
              options={[
                ["none", "No opinion"],
                ["spaced", "Spaced"],
                ["tight", "Tight"],
              ]}
              onChange={(next) => patchTypography({ slashSpacing: next })}
            />
            <CompareToggle
              what="a space before an opening bracket"
              checked={typography.spaceBeforeParenthesis}
              onChange={(next) => patchTypography({ spaceBeforeParenthesis: next })}
            />
            <CompareToggle
              what="spaces inside a hyphenated compound"
              checked={typography.spaceAfterHyphen}
              onChange={(next) => patchTypography({ spaceAfterHyphen: next })}
            />
          </fieldset>
          <p className="tf-sub">
            The space before a percent sign is set under Language → Numbers, which owns that
            convention; this section defers to it.
          </p>
        </ProfileSubsection>
      </ProfileSection>

      <ProfileSection
        id="formatting"
        title="Document formatting"
        summary="The Word style each paragraph kind must carry, and the list, table, header/footer and page-setup standards."
        supported={capabilities === null ? null : true}
        uncheckedStandards={uncheckedStandards}
      >
        <Field label="Body style">
          <Input
            value={profile.formatting.bodyStyle.styleName}
            onChange={(_event, data) =>
              patchFormatting({
                bodyStyle: { ...profile.formatting.bodyStyle, styleName: data.value },
              })
            }
          />
        </Field>

        <fieldset className="tf-standard-block">
          <legend>Named styles</legend>
          <StyleTextField
            label="Title style"
            value={profile.formatting.titleStyle?.styleName}
            onChange={(next) => patchNamedStyle("titleStyle", next)}
          />
          <StyleTextField
            label="Subtitle style"
            value={profile.formatting.subtitleStyle?.styleName}
            onChange={(next) => patchNamedStyle("subtitleStyle", next)}
          />
          <StyleTextField
            label="Caption style"
            value={profile.formatting.captions?.styleName}
            onChange={(next) => patchNamedStyle("captions", next)}
          />
        </fieldset>

        <fieldset className="tf-standard-block">
          <legend>Heading styles</legend>
          {HEADING_LEVELS.map((level) => (
            <StyleTextField
              key={level}
              label={`Heading ${level} style`}
              value={profile.formatting.headings[level]?.styleName}
              onChange={(next) => patchHeadingStyle(level, next)}
            />
          ))}
        </fieldset>

        {/*
         * Marked "partly checked" rather than unsupported, because the body style
         * above is always readable. Marking the whole section from
         * `supportsTables` alone claimed the body editor was not checked on a
         * table-less host, which is false, and stayed silent about the table
         * editor on a host that has tables but no sections — also false, and in
         * the direction that produces the false-compliance conclusion.
         */}
        <fieldset className="tf-standard-block">
          <legend>Lists</legend>
          <StyleTextField
            label="List style"
            value={lists?.styleName}
            onChange={(next) => patchLists({ styleName: stringOrUndefined(next) })}
          />
          <NumberField
            label="List level"
            min={0}
            max={8}
            value={lists?.level}
            onChange={(next) => patchLists({ level: numberOrUndefined(next) })}
          />
          <CompareToggle
            what="lists"
            checked={standardIsRequested(lists)}
            onChange={(next) => patchLists({ requested: next })}
          />
        </fieldset>

        <fieldset className="tf-standard-block">
          <legend>Tables</legend>
          <StyleTextField
            label="Table style"
            value={tables?.styleName}
            onChange={(next) => patchTables({ styleName: stringOrUndefined(next) })}
          />
          <StyleTextField
            label="Cell paragraph style"
            value={tables?.cellStyleName}
            onChange={(next) => patchTables({ cellStyleName: stringOrUndefined(next) })}
          />
          <Checkbox
            checked={tables?.headerRow === true}
            onChange={(_event, data) => patchTables({ headerRow: data.checked ? true : undefined })}
            label="The first row is a header row"
          />
          <NumberField
            label="Header rows"
            min={0}
            max={10}
            value={tables?.headerRowCount}
            onChange={(next) => patchTables({ headerRowCount: numberOrUndefined(next) })}
          />
          <CompareToggle
            what="tables"
            checked={standardIsRequested(tables)}
            onChange={(next) => patchTables({ requested: next })}
          />
        </fieldset>

        <fieldset className="tf-standard-block">
          <legend>Headers and footers</legend>
          <StyleTextField
            label="Header and footer style"
            value={headersFooters?.styleName}
            onChange={(next) => patchHeadersFooters({ styleName: stringOrUndefined(next) })}
          />
          <Checkbox
            checked={headersFooters?.required === true}
            onChange={(_event, data) =>
              patchHeadersFooters({ required: data.checked ? true : undefined })
            }
            label="Every section must have a header and a footer"
          />
          <CompareToggle
            what="headers and footers"
            checked={standardIsRequested(headersFooters)}
            onChange={(next) => patchHeadersFooters({ requested: next })}
          />
        </fieldset>

        <fieldset className="tf-standard-block">
          <legend>Page setup</legend>
          <Field label="Orientation">
            <Dropdown
              value={
                page?.orientation === "portrait"
                  ? "Portrait"
                  : page?.orientation === "landscape"
                    ? "Landscape"
                    : "Not specified"
              }
              selectedOptions={[page?.orientation ?? ""]}
              onOptionSelect={(_event, data) =>
                patchPage({
                  orientation: data.optionValue === "" ? undefined : data.optionValue,
                })
              }
            >
              <Option value="" text="Not specified">
                Not specified
              </Option>
              <Option value="portrait" text="Portrait">
                Portrait
              </Option>
              <Option value="landscape" text="Landscape">
                Landscape
              </Option>
            </Dropdown>
          </Field>
          {(["top", "bottom", "left", "right"] as const).map((edge) => (
            <NumberField
              key={edge}
              label={`${edge.charAt(0).toUpperCase()}${edge.slice(1)} margin (points)`}
              min={0}
              max={500}
              value={page?.margins?.[edge]}
              onChange={(next) =>
                patchPage({ margins: { ...page?.margins, [edge]: numberOrUndefined(next) } })
              }
            />
          ))}
          <CompareToggle
            what="page setup"
            checked={standardIsRequested(page)}
            onChange={(next) => patchPage({ requested: next })}
          />
        </fieldset>
      </ProfileSection>

      <ProfileSection
        id="structure"
        title="Document structure"
        summary="Whether a skipped heading level or an empty heading is a finding, and how deep the document may nest."
        supported={capabilities === null ? null : true}
      >
        <Checkbox
          checked={profile.structure.reportEmptyHeadings}
          onChange={(_event, data) =>
            patchStructure({ reportEmptyHeadings: data.checked === true })
          }
          label="Report empty headings"
        />
        <Checkbox
          checked={profile.structure.reportUnknownStyles}
          onChange={(_event, data) =>
            patchStructure({ reportUnknownStyles: data.checked === true })
          }
          label="Report styles ToneForge does not recognise"
        />
        <Checkbox
          checked={profile.structure.allowSkippedHeadingLevels === true}
          onChange={(_event, data) =>
            patchStructure({ allowSkippedHeadingLevels: data.checked === true })
          }
          label="Allow a skipped heading level"
        />
        <NumberField
          label="Deepest heading level"
          min={1}
          max={9}
          value={profile.structure.maxHeadingLevel}
          onChange={(next) => patchStructure({ maxHeadingLevel: numberOrUndefined(next) })}
        />
      </ProfileSection>
    </div>
  );
}
