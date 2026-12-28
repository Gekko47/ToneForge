/** What the document is judged against, and the way to change it. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  root: {
    minWidth: 0,
    maxWidth: "100%",
    paddingLeft: 0,
    paddingRight: 0,
    /* High contrast draws the border, so the name needs room inside it. */
    "@media (forced-colors: active)": { paddingLeft: "8px", paddingRight: "8px" },
  },
  name: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    maxWidth: "150px",
    fontWeight: tokens.fontWeightRegular,
  },
});

export interface ProfileSlotProps {
  name: string | null;
  onOpen: () => void;
}

export default function ProfileSlot({ name, onOpen }: ProfileSlotProps): React.ReactNode {
  const styles = useStyles();
  return (
    <Button
      appearance="transparent"
      className={styles.root}
      onClick={onOpen}
      {...(name === null ? {} : { "aria-label": `${name}, open profile`, title: name })}
    >
      <span className={styles.name}>{name ?? "Add a profile"}</span>
    </Button>
  );
}
