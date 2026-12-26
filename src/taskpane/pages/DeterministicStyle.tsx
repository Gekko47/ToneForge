import React from "react";
import ProfileEditor from "../components/ProfileEditor";
import { Breadcrumb } from "../shell";
import { parentRoute } from "../routes";
import ProfileRecordSection from "../components/ProfileRecordSection";
import { StepFlow } from "../components/common/StatePill";
import { profileStages } from "./profileStages";
import { readActiveGovernanceContext } from "../activeGovernance";
import { usePersistedState } from "../state/usePersistedState";
import { saveProfileRecord } from "../../core/state/persistence";
import type { WordCapabilities } from "../../word/capabilityProbe";

export interface DeterministicStyleProps {
  onBack: () => void;
  /**
   * The probed Word capabilities, forwarded to the profile editor.
   *
   * The pane has already probed by the time this page can be reached; the
   * value is passed rather than re-probed so the sections are marked from the
   * same evidence the review used.
   */
  capabilities?: WordCapabilities | null;
  /** Held by the router, because the first save remounts this page. */
  savedAt?: string | null;
  onSaved?: (at: string | null) => void;
}

export default function DeterministicStyle({
  onBack,
  capabilities = null,
  savedAt = null,
  onSaved,
}: DeterministicStyleProps): React.ReactNode {
  // Read from the store on every write. A copy held here kept showing the last
  // profile after another was chosen, so Publish acted on the wrong one.
  usePersistedState();
  const { record } = readActiveGovernanceContext();

  return (
    <div data-page="profile">
      <Breadcrumb parent={parentRoute("profile")} onBack={onBack} />
      {/*
        The same four stages Semantic Style shows, read from the same derivation
        (`profileStages`) rather than from a second opinion about the record. The
        rail is read-only: a profile moves through its stages by being saved and
        published, not by pressing a stage, and a rail that offered to jump would
        be offering a transition it cannot perform.
      */}
      <StepFlow stages={profileStages(record)}>
        {record !== null && <ProfileRecordSection record={record} onChange={saveProfileRecord} />}
        <ProfileEditor
          draftRevision={record?.draft?.revision}
          capabilities={capabilities}
          initialSavedAt={savedAt}
          {...(onSaved === undefined ? {} : { onSaved })}
        />
      </StepFlow>
    </div>
  );
}
