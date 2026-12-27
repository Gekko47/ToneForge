/** The status filter, progress over all items, and *Copy review log*. */
import React from "react";
import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  ProgressBar,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import { toneForgeIcons } from "../../theme/icons";
import { useSheetStyles } from "./sheetStyles";

export const STATUS_VIEWS = ["Open", "Skipped", "Fixed", "All"] as const;
export type StatusView = (typeof STATUS_VIEWS)[number];

const useStyles = makeStyles({
  root: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
  },
  progress: { flexGrow: 1, minWidth: "40px" },
});

export interface StatusLineProps {
  view: StatusView;
  onView: (view: StatusView) => void;
  resolved: number;
  total: number;
  onCopyLog: () => void;
}

export default function StatusLine({
  view,
  onView,
  resolved,
  total,
  onCopyLog,
}: StatusLineProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const Open = toneForgeIcons.collapse;
  return (
    <div className={styles.root}>
      <Menu
        checkedValues={{ status: [view] }}
        onCheckedValueChange={(_event, data) => {
          const next = STATUS_VIEWS.find((entry) => entry === data.checkedItems[0]);
          if (next !== undefined) onView(next);
        }}
      >
        <MenuTrigger disableButtonEnhancement>
          <Button
            appearance="subtle"
            className={shared.quiet}
            icon={<Open aria-hidden="true" />}
            iconPosition="after"
            aria-label={`Showing: ${view}`}
          >
            {view}
          </Button>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {STATUS_VIEWS.map((entry) => (
              <MenuItemRadio key={entry} name="status" value={entry}>
                {entry}
              </MenuItemRadio>
            ))}
            <MenuDivider />
            <MenuItem onClick={onCopyLog}>Copy review log</MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
      {total === 0 ? null : (
        <>
          <ProgressBar
            className={styles.progress}
            value={resolved / total}
            aria-label="Findings resolved"
          />
          <span className={shared.note}>{`${resolved} of ${total} done`}</span>
        </>
      )}
    </div>
  );
}
