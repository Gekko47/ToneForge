/** The dropdowns of the profile rows, with or without a "Not set". */
import React from "react";
import { Dropdown, Field, Option } from "@fluentui/react-components";
import { explained } from "./common/explained";

/**
 * A dropdown over a closed set of profile values.
 *
 * The vocabulary is passed rather than derived, because the sentence a user reads
 * is not always the stored value: `parenthesis` is stored as an enum member and
 * shown as “(5) rather than −5”.
 */
export function EnumSelect<T extends string>({
  label,
  hint,
  info,
  value,
  options,
  unset,
  onChange,
}: {
  label: string;
  hint?: string;
  /** What a reader could do without, behind an information button. */
  info?: string;
  value: T;
  /** For a setting that can be left unset: whether it is, and how to unset it. */
  unset?: { readonly now: boolean; readonly choose: () => void };
  options: readonly (readonly [T, string])[];
  onChange: (next: T) => void;
}): React.ReactNode {
  const selected = options.find(([id]) => id === value);
  const blank = unset?.now === true;
  return (
    <Field label={explained(label, info)} {...(hint === undefined ? {} : { hint })}>
      <Dropdown
        value={blank ? "Not set" : (selected?.[1] ?? value)}
        selectedOptions={[blank ? "" : value]}
        onOptionSelect={(_event, data) => {
          if (data.optionValue === "") unset?.choose();
          else onChange((data.optionValue ?? value) as T);
        }}
      >
        {unset === undefined ? null : <Option value="">Not set</Option>}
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
export function OptionalEnumSelect({
  label,
  hint,
  info,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  /** What a reader could do without, behind an information button. */
  info?: string;
  value: string | undefined;
  options: readonly (readonly [string, string])[];
  onChange: (next: string | undefined) => void;
}): React.ReactNode {
  const selected = value === undefined ? undefined : options.find(([id]) => id === value);
  return (
    <Field label={explained(label, info)} hint={hint ?? ""}>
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
