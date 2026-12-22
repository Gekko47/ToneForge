/**
 * Metadata-driven variant settings controls (Batch 19 / W3.2).
 *
 * Renders only descriptors a family batch has added alongside its schema
 * field in `StyleProfileVariants.ts`; with no implemented families the
 * component renders nothing, so no unreachable control is shown. Values are
 * read with their normative defaults and written sparsely: setting a field back
 * to default deletes the field and an empty section (D18).
 */
import React from "react";
import { Dropdown, Field, Option, Switch, makeStyles, tokens } from "@fluentui/react-components";
import {
  readVariantValue,
  writeVariantValue,
  type StyleProfileVariants,
} from "../../core/domain/StyleProfileVariants";

export interface VariantSettingOption {
  readonly value: string;
  readonly label: string;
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
    });

/** Registered descriptors; family batches append theirs beside the schema field. */
export const VARIANT_SETTING_DESCRIPTORS: readonly VariantSettingDescriptor[] = [
  {
    id: "units.internalConsistency",
    section: "units",
    field: "internalConsistency",
    label: "Check unit consistency across the document",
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
    label: "Check number and date consistency across the document",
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
      { value: "unspecified", label: "Unspecified" },
      { value: "serial", label: "Serial comma (a, b, and c)" },
      { value: "nonSerial", label: "No serial comma (a, b and c)" },
    ],
  },
  {
    id: "capitalisation.internalConsistency",
    section: "capitalisation",
    field: "internalConsistency",
    label: "Check capitalisation consistency across the document",
    help: "Reports defined terms, recurring terms, acronyms and headings that use different capitalisation.",
    control: "toggle",
    defaultValue: true,
  },
  {
    id: "abbreviations.internalConsistency",
    section: "abbreviations",
    field: "internalConsistency",
    label: "Check abbreviation consistency across the document",
    help: "Reports abbreviations defined two ways, defined terms abbreviated two ways, and defined terms written later with a different plural, hyphenation or possessive.",
    control: "toggle",
    defaultValue: true,
  },
];

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    marginTop: tokens.spacingVerticalL,
  },
  heading: {
    margin: 0,
  },
});

export interface StyleVariantSettingsProps {
  readonly value: StyleProfileVariants | undefined;
  readonly onChange: (next: StyleProfileVariants | undefined) => void;
  readonly descriptors?: readonly VariantSettingDescriptor[];
}

function ToggleSetting({
  descriptor,
  value,
  onChange,
}: {
  descriptor: Extract<VariantSettingDescriptor, { control: "toggle" }>;
  value: StyleProfileVariants | undefined;
  onChange: (next: StyleProfileVariants | undefined) => void;
}): React.ReactNode {
  const current = readVariantValue(value, descriptor);
  const checked = typeof current === "boolean" ? current : descriptor.defaultValue;
  return (
    <Field label={descriptor.label} hint={descriptor.help}>
      <Switch
        aria-label={descriptor.label}
        checked={checked}
        onChange={(_event, data) => onChange(writeVariantValue(value, descriptor, data.checked))}
      />
    </Field>
  );
}

function SelectSetting({
  descriptor,
  value,
  onChange,
}: {
  descriptor: Extract<VariantSettingDescriptor, { control: "select" }>;
  value: StyleProfileVariants | undefined;
  onChange: (next: StyleProfileVariants | undefined) => void;
}): React.ReactNode {
  const current = readVariantValue(value, descriptor);
  const selectedValue = typeof current === "string" ? current : descriptor.defaultValue;
  const selectedLabel =
    descriptor.options.find((option) => option.value === selectedValue)?.label ?? selectedValue;
  return (
    <Field label={descriptor.label} hint={descriptor.help}>
      <Dropdown
        aria-label={descriptor.label}
        value={selectedLabel}
        selectedOptions={[selectedValue]}
        onOptionSelect={(_event, data) => {
          const next = data.optionValue;
          if (next !== undefined) onChange(writeVariantValue(value, descriptor, next));
        }}
      >
        {descriptor.options.map((option) => (
          <Option key={option.value} value={option.value}>
            {option.label}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

export default function StyleVariantSettings({
  value,
  onChange,
  descriptors = VARIANT_SETTING_DESCRIPTORS,
}: StyleVariantSettingsProps): React.ReactNode {
  const styles = useStyles();
  if (descriptors.length === 0) return null;
  return (
    <section className={styles.root} aria-labelledby="style-variant-settings-heading">
      <h2 id="style-variant-settings-heading" className={styles.heading}>
        Variants
      </h2>
      {descriptors.map((descriptor) =>
        descriptor.control === "toggle" ? (
          <ToggleSetting
            key={descriptor.id}
            descriptor={descriptor}
            value={value}
            onChange={onChange}
          />
        ) : (
          <SelectSetting
            key={descriptor.id}
            descriptor={descriptor}
            value={value}
            onChange={onChange}
          />
        ),
      )}
    </section>
  );
}
