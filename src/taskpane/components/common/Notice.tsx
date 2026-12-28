import React from "react";
import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { toneForgeIcons } from "../../theme/icons";
import { meaning } from "../../theme/tokens";

const useStyles = makeStyles({
  root: {
    display: "flex",
    alignItems: "flex-start",
    gap: tokens.spacingHorizontalS,
    paddingLeft: tokens.spacingHorizontalS,
    borderLeft: `3px solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
  },
  warning: { borderLeftColor: meaning.differsBar },
  error: { borderLeftColor: meaning.fixFirst },
  success: { borderLeftColor: meaning.done },
  icon: { flexShrink: 0, height: "20px", "& svg": { width: "20px", height: "20px" } },
  errorIcon: { color: meaning.fixFirst },
  successIcon: { color: meaning.done },
  body: { minWidth: 0, overflowWrap: "anywhere" },
  title: { fontWeight: tokens.fontWeightSemibold },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
    marginTop: tokens.spacingVerticalS,
  },
});

export type NoticeIntent = "info" | "warning" | "error" | "success";

export interface NoticeProps {
  intent: NoticeIntent;
  title?: React.ReactNode;
  actions?: React.ReactNode;
  id?: string;
  /** Only `alert`, for a refusal of what was just pressed. Outcomes use the shell region. */
  role?: "alert" | "note";
  children?: React.ReactNode;
}

const ICON = {
  info: toneForgeIcons.info,
  warning: toneForgeIcons.warning,
  error: toneForgeIcons.error,
  success: toneForgeIcons.success,
} as const;

/** The one inline message: plain text, an icon and a coloured edge, never a filled panel. */
export function Notice({
  intent,
  title,
  actions,
  id,
  role,
  children,
}: NoticeProps): React.ReactNode {
  const styles = useStyles();
  const Icon = ICON[intent];
  return (
    <div
      id={id}
      role={role}
      data-intent={intent}
      className={mergeClasses(
        styles.root,
        intent === "warning" && styles.warning,
        intent === "error" && styles.error,
        intent === "success" && styles.success,
      )}
    >
      <span
        aria-hidden="true"
        className={mergeClasses(
          styles.icon,
          intent === "error" && styles.errorIcon,
          intent === "success" && styles.successIcon,
        )}
      >
        <Icon />
      </span>
      <div className={styles.body}>
        {title ? <span className={styles.title}>{title} </span> : null}
        {children}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </div>
  );
}
