import React from "react";
import { Dropdown, Field, Option } from "@fluentui/react-components";
import { useTheme, type ThemePreference } from "../theme";

const THEMES: Record<ThemePreference, string> = {
  system: "Automatic",
  light: "Light",
  dark: "Dark",
};

/** Appearance only. No document or provider behaviour is affected here. */
export default function StylingSettingsSection(): React.ReactNode {
  const { themePreference, setThemePreference } = useTheme();
  return (
    <section className="tf-settings-section" aria-labelledby="styling-heading">
      <h2 id="styling-heading">Appearance</h2>
      <Field label="Theme">
        <Dropdown
          value={THEMES[themePreference]}
          selectedOptions={[themePreference]}
          onOptionSelect={(_event, data) => {
            const value = data.optionValue;
            if (value === "system" || value === "light" || value === "dark") {
              setThemePreference(value);
            }
          }}
        >
          {(["system", "light", "dark"] as const).map((key) => (
            <Option key={key} value={key}>
              {THEMES[key]}
            </Option>
          ))}
        </Dropdown>
      </Field>
    </section>
  );
}
