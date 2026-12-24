/**
 * Resolution options for one review item (v2 §3.2).
 *
 * Options render in the order the presenter supplies, primary first. A
 * disabled option states its reason as visible text referenced by the control,
 * so no control is a silent dead end (ADR-0069). Style group choices select
 * first and preview before Apply; a safe preselected one-click option applies
 * in one press, and asks once when tracked editing is off.
 */
import React, { useEffect, useState } from "react";
import {
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { ChangePreview, ResolutionOption } from "../resolutions";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    marginTop: tokens.spacingVerticalS,
  },
  options: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: tokens.spacingHorizontalS,
  },
  option: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    maxWidth: "100%",
  },
  helper: {
    margin: 0,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  reason: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  panelTitle: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  panelText: {
    margin: 0,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  manualList: {
    margin: `${tokens.spacingVerticalXXS} 0 0`,
    paddingLeft: tokens.spacingHorizontalM,
    fontSize: tokens.fontSizeBase200,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalS,
    alignItems: "center",
  },
});

export interface ResolutionBarProps {
  itemKey: string;
  resolutions: readonly ResolutionOption[];
  onSelect: (resolution: ResolutionOption) => void;
  /** Shown instead of applying immediately when tracked editing is off. */
  oneClickConfirmation?: string | null | undefined;
}

export default function ResolutionBar({
  itemKey,
  resolutions,
  onSelect,
  oneClickConfirmation = null,
}: ResolutionBarProps): React.ReactNode {
  const styles = useStyles();
  const baseId = React.useId().replace(/:/g, "");
  const decision = resolutions.some((resolution) => resolution.choice === true);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => resolutions.find((resolution) => resolution.preselected === true)?.id ?? null,
  );
  const [preview, setPreview] = useState<ChangePreview | null>(null);
  const [pending, setPending] = useState<ResolutionOption | null>(null);

  useEffect(() => {
    setSelectedId(resolutions.find((resolution) => resolution.preselected === true)?.id ?? null);
    setPreview(null);
    setPending(null);
  }, [itemKey]);

  const selected = resolutions.find((resolution) => resolution.id === selectedId) ?? null;
  const overflow = resolutions.filter((resolution) => resolution.overflow === true);

  function showPreview(resolution: ResolutionOption): void {
    if (resolution.preview === undefined) {
      setPreview({ before: "", after: "", note: "No preview is available for this choice." });
      return;
    }
    void resolution
      .preview()
      .then((next) => setPreview(next))
      .catch(() =>
        setPreview({ before: "", after: "", note: "Preview is unavailable right now." }),
      );
  }

  function choose(resolution: ResolutionOption): void {
    if (resolution.oneClick === true && resolution.id === selectedId) {
      requestApply(resolution);
      return;
    }
    setSelectedId(resolution.id);
    setPending(null);
    showPreview(resolution);
  }

  function requestApply(resolution: ResolutionOption | null): void {
    if (resolution === null) return;
    if (oneClickConfirmation !== null && oneClickConfirmation.length > 0) {
      setPending(resolution);
      return;
    }
    onSelect(resolution);
  }

  const applyDisabledReason = selected === null ? "Choose an option first." : null;

  return (
    <div className={styles.root}>
      <div className={styles.options} role="group" aria-label="Resolutions">
        {resolutions
          .filter((resolution) => resolution.overflow !== true)
          .map((resolution, index) => {
            const helperId = `resolution-${itemKey}-${baseId}-${index}`;
            const helper =
              resolution.enabled || resolution.disabledReason === undefined
                ? resolution.description
                : resolution.disabledReason;
            const helperClass = resolution.enabled ? styles.helper : styles.reason;
            const isChoice = resolution.choice === true;
            const isSelected = selectedId === resolution.id;
            const appearance = decision
              ? isSelected
                ? "primary"
                : "secondary"
              : index === 0
                ? "primary"
                : "secondary";
            return (
              <div key={resolution.id} className={styles.option}>
                <Button
                  appearance={appearance}
                  disabled={!resolution.enabled}
                  aria-describedby={helperId}
                  {...(isChoice ? { "aria-pressed": isSelected } : {})}
                  onClick={() => {
                    if (!resolution.enabled) return;
                    if (isChoice) choose(resolution);
                    else onSelect(resolution);
                  }}
                >
                  {resolution.label}
                </Button>
                <p id={helperId} className={helperClass}>
                  {helper}
                </p>
              </div>
            );
          })}
        {overflow.length > 0 ? (
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button appearance="subtle">More</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {overflow.map((resolution) => (
                  <MenuItem
                    key={resolution.id}
                    disabled={!resolution.enabled}
                    onClick={() => onSelect(resolution)}
                  >
                    {resolution.enabled
                      ? resolution.label
                      : `${resolution.label}: ${resolution.disabledReason ?? "not available"}`}
                  </MenuItem>
                ))}
              </MenuList>
            </MenuPopover>
          </Menu>
        ) : null}
      </div>

      {decision ? (
        <div className={styles.actions}>
          <Button
            appearance="secondary"
            disabled={selected === null}
            onClick={() => {
              if (selected !== null) showPreview(selected);
            }}
          >
            Preview changes
          </Button>
          <Button
            appearance="primary"
            disabled={selected === null}
            aria-describedby={applyDisabledReason === null ? undefined : `${baseId}-apply-reason`}
            onClick={() => requestApply(selected)}
          >
            Apply
          </Button>
          {applyDisabledReason !== null ? (
            <p id={`${baseId}-apply-reason`} className={styles.reason}>
              {applyDisabledReason}
            </p>
          ) : null}
        </div>
      ) : null}

      {pending !== null ? (
        <div className={styles.panel} role="group" aria-label="Confirm apply">
          <p className={styles.panelText}>{oneClickConfirmation}</p>
          <div className={styles.actions}>
            <Button
              appearance="primary"
              onClick={() => {
                const chosen = pending;
                setPending(null);
                onSelect(chosen);
              }}
            >
              Apply changes
            </Button>
            <Button appearance="secondary" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {preview !== null ? (
        <div className={styles.panel} role="group" aria-label="Preview">
          <p className={styles.panelTitle}>Preview</p>
          <p className={styles.panelText}>{`Before: ${preview.before}`}</p>
          <p className={styles.panelText}>{`After: ${preview.after}`}</p>
          {preview.note !== undefined ? <p className={styles.panelText}>{preview.note}</p> : null}
        </div>
      ) : null}

      {selected !== null && selected.manual !== undefined && selected.manual.length > 0 ? (
        <div className={styles.panel} role="group" aria-label="Manual edits">
          <p className={styles.panelTitle}>Edit these by hand</p>
          <ul className={styles.manualList}>
            {selected.manual.map((edit, index) => (
              <li key={`${edit.location}-${index}`}>
                {`"${edit.before}" at ${edit.location}: ${edit.reason}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
