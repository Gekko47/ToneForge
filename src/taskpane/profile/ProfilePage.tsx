/**
 * The one Profile page, for each of its tabs (ADR-0195).
 *
 * The picker says which profile is in use, the rows say what it holds, and a row
 * opens in place of the page. A change waits as a draft until *Use now*.
 */
import React from "react";
import { Button } from "@fluentui/react-components";
import {
  loadSemanticSampleEvidence,
  saveSemanticSampleEvidence,
} from "../../core/state/persistence";
import { selectRecordList } from "../../core/state/profileSelectors";
import { setActiveProfile } from "../../core/state";
import { hasStyle, hasTone, withTone } from "../../core/domain/profileHalves";
import { createEmptySemanticStyleProfile } from "../../core/domain/SemanticStyleProfile";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import type { LearnStyleEvidence } from "../../style/learnStyle";
import type { WordCapabilities } from "../../word/capabilityProbe";
import SemanticProfileEditor from "../components/SemanticProfileEditor";
import { useConfirmDialog } from "../components/common/ConfirmDialog";
import { Notice } from "../components/common/Notice";
import { usePersistedState } from "../state/usePersistedState";
import { SheetFrame } from "../workspace/components/ReviewSheet";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { ChangesBar } from "./ChangesBar";
import { LearnStyle } from "./LearnStyle";
import { LearnTone } from "./LearnTone";
import { NewProfile } from "./NewProfile";
import { ProfileHistory } from "./ProfileHistory";
import { profileHistory } from "./history";
import { ProfilePicker } from "./ProfilePicker";
import { ProfileRowsContext, type ProfileRowsState } from "./ProfileRows";
import { ProtectionHistory } from "./ProtectionHistory";
import { ProtectionRows } from "./ProtectionRows";
import { RenameProfile } from "./RenameProfile";
import { StyleRows } from "./StyleRows";
import {
  copyAndUse,
  createAndUse,
  deleteProfile,
  renameProfile,
  withStyle,
} from "./profileActions";
import { profileRow } from "./rows";
import { useOutcome, type ProfileNotice } from "./useOutcome";
import { useProfileDraft } from "./useProfileDraft";

export type ProfileTab = "style" | "tone" | "protection";

export interface ProfilePageProps {
  tab: ProfileTab;
  capabilities?: WordCapabilities | null;
  onOpenSettings: () => void;
  onOpenStyle: () => void;
  /**
   * Held by the router. Using the first style swaps the pane's shell and mounts
   * this page again, and the outcome must still be spoken.
   */
  notice: ProfileNotice | null;
  onNotice: (notice: ProfileNotice) => void;
}

type Sheet =
  | { readonly kind: "row"; readonly id: string }
  | { readonly kind: "new" | "learn" | "rename" | "history" };

const DATA_PAGE: Record<ProfileTab, string> = {
  style: "profile",
  tone: "semantic-style",
  protection: "governance-policy",
};

function evidenceWords(id: string): string | null {
  const evidence = loadSemanticSampleEvidence(id);
  if (evidence === null) return null;
  const source = {
    text_file: evidence.filename ?? "a .txt file",
    pasted_text: "pasted text",
    word_selection: "a selection",
    word_document: "a document",
  }[evidence.source];
  return `Learned from ${evidence.wordCount} words of ${source}, ${evidence.capturedAt.slice(0, 10)}. The sample is not kept.`;
}

export default function ProfilePage({
  tab,
  capabilities = null,
  onOpenSettings,
  onOpenStyle,
  notice,
  onNotice,
}: ProfilePageProps): React.ReactNode {
  const shared = useSheetStyles();
  const draft = useProfileDraft();
  const { record, profile, changes, edit, flush } = draft;
  const profiles = selectRecordList(usePersistedState());
  const { confirm, dialog } = useConfirmDialog();
  const root = React.useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = React.useState<Sheet | null>(null);
  /** Undo gives the open controls their values afresh. */
  const [undone, setUndone] = React.useState(0);

  const focusOn = useOutcome(root, notice);

  function say(text: string): void {
    onNotice({ text });
  }

  function open(next: Sheet): void {
    if (flush()) setSheet(next);
  }

  /** Back to the rows, in the place they were left. */
  const from = React.useRef<Sheet | null>(null);
  function close(): void {
    from.current = sheet;
    setSheet(null);
  }
  React.useEffect(() => {
    if (sheet !== null || from.current === null) return;
    const left = from.current;
    from.current = null;
    const selector =
      left.kind === "row"
        ? `[data-profile-row="${left.id}"]`
        : left.kind === "learn"
          ? "[data-profile-learn]"
          : "[data-profile-menu]";
    if (!focusOn(selector)) focusOn("[data-profile-picker]");
  }, [sheet, focusOn]);

  function start(name: string, next: StyleProfile): void {
    if (profile !== null && tab === "style" && sheet === null) {
      // The profile in use has a tone and no style: this fills it.
      edit((current) => withStyle(current, next));
      flush();
      say("Style added. Press Use now to use it.");
      return;
    }
    if (!flush()) return;
    setSheet(null);
    say(`${createAndUse(name, next)} is in use.`);
  }

  async function remove(): Promise<void> {
    if (record === null) return;
    const agreed = await confirm({
      title: `Delete "${record.name}"?`,
      message: "This removes its style, tone, protection and history. It cannot be undone.",
      confirmLabel: "Delete profile",
      danger: true,
    });
    if (!agreed) return;
    flush();
    const next = deleteProfile(record.id);
    say(`${record.name} deleted. ${next ?? "No profile"} is in use.`);
  }

  function keepTone(
    merge: Parameters<React.ComponentProps<typeof LearnTone>["onKeep"]>[0],
    evidence: LearnStyleEvidence,
  ): void {
    if (record === null) return;
    edit((current) =>
      withTone(
        current,
        merge(hasTone(current) ? current.semantic : createEmptySemanticStyleProfile()),
      ),
    );
    flush();
    const { source, filename, documentId, wordCount, sentenceCount, paragraphCount } = evidence;
    saveSemanticSampleEvidence({
      id: record.id,
      source,
      ...(filename === undefined ? {} : { filename }),
      ...(documentId === undefined ? {} : { documentId }),
      wordCount,
      sentenceCount,
      paragraphCount,
      capturedAt: evidence.capturedAt,
      sampleHash: evidence.sampleHash,
    });
    close();
    say("Tone added. Press Use now to use it.");
  }

  const rows: ProfileRowsState = {
    open: sheet?.kind === "row" ? sheet.id : null,
    onOpen: (id) => open({ kind: "row", id }),
    onBack: () => {
      if (flush()) close();
    },
    valueOf: (id) => (profile === null ? "" : profileRow(id).value(profile)),
    changed: new Set(changes.map(({ id }) => id)),
  };

  const picker = (
    <ProfilePicker
      profiles={profiles}
      inUse={record}
      onChoose={(id) => {
        if (!flush()) return;
        setActiveProfile(id);
        say(`${profiles.find((entry) => entry.id === id)?.name ?? "Profile"} is in use.`);
      }}
      onNew={() => open({ kind: "new" })}
      onRename={() => open({ kind: "rename" })}
      onHistory={() => open({ kind: "history" })}
      onCopy={() => {
        if (record === null || !flush()) return;
        const name = copyAndUse(record.id);
        if (name !== null) say(`${name} is in use.`);
      }}
      onDelete={() => void remove()}
    />
  );

  const learnButton = (
    <div>
      <Button data-profile-learn="" onClick={() => open({ kind: "learn" })}>
        Learn from a sample
      </Button>
    </div>
  );

  function body(): React.ReactNode {
    if (record === null || profile === null) {
      return (
        <>
          {profiles.length === 0 ? null : picker}
          <h2 className={shared.title}>Add a profile</h2>
          <NewProfile onStart={start} />
        </>
      );
    }
    if (tab === "protection") {
      return (
        <ProtectionRows
          key={record.id}
          recordId={record.id}
          header={picker}
          onSay={say}
          onAddStyle={onOpenStyle}
        />
      );
    }
    if (tab === "style") {
      if (!hasStyle(profile)) {
        return (
          <>
            {picker}
            <h2 className={shared.title}>Add a style</h2>
            <NewProfile key={record.id} onStart={start} />
          </>
        );
      }
      return (
        <>
          {rows.open === null ? picker : null}
          <StyleRows
            key={`${record.id}:${undone}`}
            profile={profile}
            capabilities={capabilities}
            rows={rows}
            edit={edit}
          />
          {rows.open === null ? learnButton : null}
        </>
      );
    }
    if (!hasTone(profile)) {
      return (
        <>
          {picker}
          <h2 className={shared.title}>Add a tone</h2>
          <div className={shared.row}>
            <Button data-profile-learn="" onClick={() => open({ kind: "learn" })}>
              Learn from a sample
            </Button>
            <Button
              onClick={() => {
                edit((current) => withTone(current, createEmptySemanticStyleProfile()));
                flush();
                say("Tone added. Press Use now to use it.");
              }}
            >
              Standard settings
            </Button>
          </div>
        </>
      );
    }
    const evidence = evidenceWords(record.id);
    return (
      <>
        {rows.open === null ? picker : null}
        <ProfileRowsContext.Provider value={rows}>
          <SemanticProfileEditor
            key={`${record.id}:${undone}`}
            semantic={profile.semantic}
            onSave={(semantic) => edit((current) => withTone(current, semantic))}
          />
        </ProfileRowsContext.Provider>
        {rows.open === null ? learnButton : null}
        {rows.open === null && evidence !== null ? <p className={shared.note}>{evidence}</p> : null}
      </>
    );
  }

  function page(): React.ReactNode {
    if (record === null || sheet === null || sheet.kind === "row") return body();
    switch (sheet.kind) {
      case "new":
        return (
          <SheetFrame title="New profile" backLabel="Profile" onBack={close} focusKey="new">
            <NewProfile onStart={start} />
          </SheetFrame>
        );
      case "learn":
        return (
          <SheetFrame
            title={tab === "tone" ? "Learn a tone" : "Learn a style"}
            backLabel="Profile"
            onBack={close}
            focusKey="learn"
          >
            {tab === "tone" ? (
              <LearnTone onOpenSettings={onOpenSettings} onKeep={keepTone} />
            ) : (
              <LearnStyle
                action={(kept) => `Keep ${kept}`}
                onKeep={(apply) => {
                  edit(apply);
                  flush();
                  close();
                  say("Added. Press Use now to use it.");
                }}
              />
            )}
          </SheetFrame>
        );
      case "rename":
        return (
          <RenameProfile
            name={record.name}
            taken={profiles.filter(({ id }) => id !== record.id).map(({ name }) => name)}
            onBack={close}
            onRename={(name) => {
              renameProfile(record.id, name);
              close();
              say(`Renamed to ${name}.`);
            }}
          />
        );
      case "history":
        return tab === "protection" ? (
          <ProtectionHistory recordId={record.id} onBack={close} onSay={say} />
        ) : (
          <ProfileHistory
            entries={profileHistory(record)}
            onBack={close}
            onGoBack={(revision, when) => {
              draft.goBack(revision);
              say(`The version of ${when} is in use.`);
            }}
          />
        );
    }
  }

  return (
    <div data-page={DATA_PAGE[tab]} className={shared.stack} ref={root}>
      {dialog}
      {draft.error === null ? null : (
        <Notice intent="error" role="alert">
          {draft.error}
        </Notice>
      )}
      {page()}
      {tab !== "protection" && (sheet === null || sheet.kind === "row") ? (
        <ChangesBar
          count={changes.length}
          onUndo={() => {
            draft.undo();
            setUndone((count) => count + 1);
            say("Changes undone.");
          }}
          onUse={() => {
            if (draft.useNow()) say("Your changes are in use.");
          }}
        />
      ) : null}
    </div>
  );
}
