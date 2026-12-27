import React from "react";
import { Dropdown, Field, Option } from "@fluentui/react-components";
import {
  DecisionFallbackPolicySchema,
  type DecisionFallbackPolicy,
} from "../../core/domain/LlmRole";
import { FALLBACK_POLICY_OPTIONS } from "../settings/llmSettingsModel";

export interface DecisionFallbackPolicyControlProps {
  value: DecisionFallbackPolicy;
  onChange: (next: DecisionFallbackPolicy) => void;
  disabled?: boolean;
}

const OPTIONS = FALLBACK_POLICY_OPTIONS;

/**
 * Dropdown for the decision fallback policy.
 *
 * What Substance does with an unclear conflict when no second model can answer.
 */
export function DecisionFallbackPolicyControl({
  value,
  onChange,
  disabled,
}: DecisionFallbackPolicyControlProps): React.ReactNode {
  return (
    <Field label="When there is no second opinion">
      <Dropdown
        value={OPTIONS.find((option) => option.key === value)?.text ?? ""}
        selectedOptions={[value]}
        disabled={disabled ?? false}
        onOptionSelect={(_event, data) => {
          const parsed = DecisionFallbackPolicySchema.safeParse(data.optionValue);
          if (parsed.success) onChange(parsed.data);
        }}
      >
        {OPTIONS.map((option) => (
          <Option key={option.key} value={option.key}>
            {option.text}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}
