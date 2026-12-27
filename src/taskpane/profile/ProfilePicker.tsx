/** Which profile is in use, and what can be done with it. The same on all three tabs. */
import React from "react";
import {
  Button,
  Dropdown,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Option,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { ProfileSummary } from "../../core/state/profileSelectors";
import { toneForgeIcons } from "../theme/icons";
import { meaning } from "../theme/tokens";

const useStyles = makeStyles({
  root: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalXS,
  },
  picker: { flex: "1 1 0", minWidth: 0 },
  danger: { color: meaning.fixFirst },
});

export interface ProfilePickerProps {
  profiles: readonly ProfileSummary[];
  /** The profile in use, or null when none is. */
  inUse: { id: string; name: string } | null;
  onChoose: (id: string) => void;
  onNew: () => void;
  onRename: () => void;
  onCopy: () => void;
  onHistory: () => void;
  onDelete: () => void;
}

export function ProfilePicker({
  profiles,
  inUse,
  onChoose,
  onNew,
  onRename,
  onCopy,
  onHistory,
  onDelete,
}: ProfilePickerProps): React.ReactNode {
  const styles = useStyles();
  const More = toneForgeIcons.more;
  return (
    <div className={styles.root}>
      <Dropdown
        aria-label="Profile in use"
        className={styles.picker}
        button={{ "data-profile-picker": "" } as React.ComponentProps<"button">}
        placeholder="Choose a profile"
        value={inUse?.name ?? ""}
        selectedOptions={inUse === null ? [] : [inUse.id]}
        onOptionSelect={(_event, data) => {
          if (data.optionValue !== undefined && data.optionValue !== inUse?.id) {
            onChoose(data.optionValue);
          }
        }}
      >
        {profiles.map(({ id, name }) => (
          <Option key={id} value={id} text={name}>
            {name}
          </Option>
        ))}
      </Dropdown>
      {inUse === null ? null : (
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <Button
              appearance="subtle"
              aria-label="Profile options"
              title="Profile options"
              data-profile-menu=""
              icon={<More aria-hidden="true" />}
            />
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <MenuItem onClick={onNew}>New profile</MenuItem>
              <MenuDivider />
              <MenuItem onClick={onRename}>Rename</MenuItem>
              <MenuItem onClick={onCopy}>Copy</MenuItem>
              <MenuItem onClick={onHistory}>History</MenuItem>
              <MenuDivider />
              <MenuItem className={styles.danger} onClick={onDelete}>
                Delete
              </MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
      )}
    </div>
  );
}
