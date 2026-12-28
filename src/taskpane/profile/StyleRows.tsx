/** The Style tab's rows. The checks of a document with itself sit beside the settings they concern. */
import React from "react";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import type { WordCapabilities } from "../../word/capabilityProbe";
import DeterministicStyleSections from "../components/DeterministicStyleSections";
import StyleVariantSettings from "../components/StyleVariantSettings";
import { VARIANT_SETTING_DESCRIPTORS } from "../components/variantSettingDescriptors";
import { markSettings } from "../../core/domain/unsetSettings";
import { ProfileRowsContext, type ProfileRowsState } from "./ProfileRows";
import { profileRow } from "./rows";

/** Every descriptor belongs to the row that owns its section. */
export function descriptorsOf(id: string): typeof VARIANT_SETTING_DESCRIPTORS {
  const { paths } = profileRow(id);
  return VARIANT_SETTING_DESCRIPTORS.filter(({ section }) => paths.includes(`variants.${section}`));
}

export interface StyleRowsProps {
  profile: StyleProfile;
  capabilities: WordCapabilities | null;
  rows: ProfileRowsState;
  edit: (change: (profile: StyleProfile) => StyleProfile) => void;
}

export function StyleRows({ profile, capabilities, rows, edit }: StyleRowsProps): React.ReactNode {
  return (
    <ProfileRowsContext.Provider
      value={{
        ...rows,
        extra: (id) => (
          <StyleVariantSettings
            descriptors={descriptorsOf(id)}
            value={profile.variants}
            onChange={(variants) =>
              edit((current) => {
                const { variants: _before, ...rest } = current;
                return variants === undefined ? rest : { ...rest, variants };
              })
            }
          />
        ),
      }}
    >
      <DeterministicStyleSections
        profile={profile}
        capabilities={capabilities}
        onChange={({ language, typography, formatting, structure, unset = [] }) =>
          edit((current) =>
            markSettings(
              { ...current, language, typography, formatting, structure, unset: [] },
              unset,
              false,
            ),
          )
        }
      />
    </ProfileRowsContext.Provider>
  );
}
