/**
 * Metadata-driven variant settings controls (Batch 19 / W3.2; spelling Batch 27).
 *
 * Renders only descriptors a family batch has added alongside its schema
 * field in `StyleProfileVariants.ts`; with no implemented families the
 * component renders nothing, so no unreachable control is shown. Values are
 * read with their normative defaults and written sparsely: setting a field back
 * to default deletes the field and an empty section (D18).
 */
import React from "react";
import {
  Dropdown,
  Field,
  Option,
  Switch,
  Textarea,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import {
  readVariantPreferenceMap,
  readVariantStringList,
  readVariantValue,
  writeVariantPreference,
  writeVariantStringList,
  writeVariantValue,
  type StyleProfileVariants,
} from "../../core/domain/StyleProfileVariants";
import {
  VARIANT_SETTING_DESCRIPTORS,
  type VariantSettingDescriptor,
} from "./variantSettingDescriptors";

export {
  VARIANT_SETTING_DESCRIPTORS,
  type VariantSettingDescriptor,
  type VariantSettingOption,
} from "./variantSettingDescriptors";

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

function ListSetting({
  descriptor,
  value,
  onChange,
}: {
  descriptor: Extract<VariantSettingDescriptor, { control: "list" }>;
  value: StyleProfileVariants | undefined;
  onChange: (next: StyleProfileVariants | undefined) => void;
}): React.ReactNode {
  const current = readVariantStringList(value, descriptor);
  return (
    <Field label={descriptor.label} hint={descriptor.help}>
      <Textarea
        aria-label={descriptor.label}
        value={current.join("\n")}
        onChange={(_event, data) => {
          const entries = data.value
            .split(/\r?\n/u)
            .map((line) => line.trim())
            .filter((line) => line.length > 0)
            .slice(0, descriptor.maxItems);
          onChange(writeVariantStringList(value, descriptor, entries));
        }}
      />
    </Field>
  );
}

function PreferenceMapSetting({
  descriptor,
  value,
  onChange,
}: {
  descriptor: Extract<VariantSettingDescriptor, { control: "preferenceMap" }>;
  value: StyleProfileVariants | undefined;
  onChange: (next: StyleProfileVariants | undefined) => void;
}): React.ReactNode {
  const current = readVariantPreferenceMap(value, descriptor);
  return (
    <Field label={descriptor.label} hint={descriptor.help}>
      <div>
        {descriptor.families.map((family) => {
          const selected = current[family.value] ?? descriptor.defaultValue;
          const selectedLabel =
            selected === "a" ? "First form" : selected === "b" ? "Second form" : "Unspecified";
          return (
            <Dropdown
              key={family.value}
              aria-label={`Preferred spelling: ${family.label}`}
              value={selectedLabel}
              selectedOptions={[selected]}
              onOptionSelect={(_event, data) => {
                const next = data.optionValue;
                if (next !== undefined) {
                  onChange(writeVariantPreference(value, descriptor, family.value, next));
                }
              }}
            >
              <Option value="">Unspecified</Option>
              <Option value="a">First form</Option>
              <Option value="b">Second form</Option>
            </Dropdown>
          );
        })}
      </div>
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
      {descriptors.map((descriptor) => {
        if (descriptor.control === "toggle") {
          return (
            <ToggleSetting
              key={descriptor.id}
              descriptor={descriptor}
              value={value}
              onChange={onChange}
            />
          );
        }
        if (descriptor.control === "select") {
          return (
            <SelectSetting
              key={descriptor.id}
              descriptor={descriptor}
              value={value}
              onChange={onChange}
            />
          );
        }
        if (descriptor.control === "list") {
          return (
            <ListSetting
              key={descriptor.id}
              descriptor={descriptor}
              value={value}
              onChange={onChange}
            />
          );
        }
        return (
          <PreferenceMapSetting
            key={descriptor.id}
            descriptor={descriptor}
            value={value}
            onChange={onChange}
          />
        );
      })}
    </section>
  );
}
