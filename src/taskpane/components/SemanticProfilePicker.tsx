/**
 * SemanticProfilePicker — choose, create, and delete profiles from the Tone tab.
 *
 * It lists every profile, not only those with a tone: there is one profile in
 * use, and choosing here changes its style and protection too (ADR-0194).
 *
 * "Start blank" is not a convenience. Learn Style requires a sample that passes
 * the quality gate, so without it the tab is unreachable for anyone whose
 * document is too short, and the one route in runs a model over their prose.
 */
import React from "react";
import { Button } from "@fluentui/react-components";
import { useConfirmDialog } from "./common/ConfirmDialog";
import type { ProfileSummary } from "../../core/state/profileSelectors";

export interface SemanticProfilePickerProps {
  /** Every profile, newest activity first. */
  records: ProfileSummary[];
  /** The profile currently in effect, or null when there is none. */
  activeId: string | null;
  /** A blank tone goes into the profile in use, rather than into a new one. */
  fillsCurrent: boolean;
  onSelect: (id: string) => void;
  onCreateEmpty: () => void;
  onDelete: (id: string) => void;
}

export default function SemanticProfilePicker({
  records,
  activeId,
  fillsCurrent,
  onSelect,
  onCreateEmpty,
  onDelete,
}: SemanticProfilePickerProps): React.ReactNode {
  const { confirm, dialog } = useConfirmDialog();
  const actionsRef = React.useRef<HTMLDivElement>(null);
  const [deleted, setDeleted] = React.useState<string | null>(null);

  // The dialog hands focus back to the button that opened it, which went with
  // the row, so it goes to the next control that is always here.
  React.useEffect(() => {
    if (deleted !== null) actionsRef.current?.querySelector("button")?.focus();
  }, [deleted]);

  /*
   * Deleting a profile is destructive and irreversible, so it confirms first
   * (spec §19, ADR-0133). The dialog is rendered inside this section rather
   * than portalled to the pane root: it is scoped to the list it acts on, and
   * the shared helper still focus-traps and dismisses on Escape.
   */
  async function confirmDelete(record: ProfileSummary): Promise<void> {
    const confirmed = await confirm({
      title: `Delete "${record.name}"?`,
      message: "This removes its style, tone, protection and history. It cannot be undone.",
      confirmLabel: "Delete profile",
      danger: true,
    });
    if (confirmed) {
      onDelete(record.id);
      setDeleted(record.id);
    }
  }

  return (
    <section aria-labelledby="semantic-profiles-heading">
      {dialog}
      <h2 id="semantic-profiles-heading">Profiles</h2>

      {records.length === 0 ? (
        <p className="tf-sub">No profiles yet.</p>
      ) : (
        <ul aria-label="Profiles" className="tf-published-list">
          {records.map((record) => {
            const active = record.id === activeId;
            return (
              <li key={record.id}>
                <span>{record.name}</span>
                {active ? (
                  <span className="tf-published-active">In use</span>
                ) : (
                  /*
                   * The profile's name rides in the accessible name, not just
                   * visually. Two buttons both reading "Use" tell a
                   * screen reader user nothing about which one they are on, and
                   * a list of them is not a list they can navigate.
                   */
                  <Button onClick={() => onSelect(record.id)} aria-label={`Use ${record.name}`}>
                    Use
                  </Button>
                )}
                {/*
                  Deleting the only profile is offered, and lands the pane back on
                  the "no profile" state rather than stranding it. A control that
                  refuses the one action that would leave the user stuck is worse
                  than one that lets them back out.
                */}
                <Button
                  onClick={() => void confirmDelete(record)}
                  aria-label={`Delete ${record.name}`}
                >
                  Delete
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="tf-actions" ref={actionsRef}>
        <Button onClick={onCreateEmpty}>
          {fillsCurrent ? "Start blank" : "New profile, blank tone"}
        </Button>
      </div>
    </section>
  );
}
