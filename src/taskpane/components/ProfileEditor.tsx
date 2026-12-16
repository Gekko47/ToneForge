import React from "react";
import {
  Button,
  Dropdown,
  Field,
  Input,
  MessageBar,
  Option,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { DeterministicStyleProfile } from "../../core/domain/StyleProfile";
import {
  createEmptyProfile,
  formatRevision,
  StyleProfileSchema,
  type HouseStyle,
  type Revision,
  type StyleProfile,
  type TypographyRules,
} from "../../core/domain/StyleProfile";
import {
  createProfileRecord,
  loadProfileRecord,
  loadState,
  saveProfileRecord,
  setActiveProfile,
} from "../../core/state/index";
import { effectiveProfile, updateDraft, type ProfileRecord } from "../../core/domain/ProfileRecord";
import { selectAllProfiles } from "../../core/state/profileSelectors";
import { diffProfiles } from "../../style/versioning";
import VersionDiff from "./VersionDiff";
import DeterministicStyleSections from "./DeterministicStyleSections";
import { DisclosurePanel, StickyActionBar, useConfirmDialog } from "./common";
import type { WordCapabilities } from "../../word/capabilityProbe";
import { SECTION_COPY } from "../copy/sectionCopy";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";

const useEditorNoteStyles = makeStyles({
  root: {
    marginTop: tokens.spacingVerticalL,
  },
});

/**
 * The deterministic style fields this editor owns.
 *
 * There is deliberately no `semantic` here. This tab is the deterministic style
 * profile; semantic style is authored on the Semantic tab. `buildCandidate`
 * carries `baseProfile.semantic` through untouched rather than rebuilding it,
 * so editing a dash rule cannot silently reset the profile's learned tone and
 * voice to whatever a hidden form field happened to hold.
 */
interface ProfileFormValues {
  name: string;
  emDash: TypographyRules["emDash"];
  enDashSpacing: TypographyRules["enDashSpacing"];
  doubleQuotes: TypographyRules["doubleQuotes"];
  singleQuotes: TypographyRules["singleQuotes"];
  apostrophes: TypographyRules["apostrophes"];
  decimalSeparator: TypographyRules["decimalSeparator"];
  thousandsSeparator: TypographyRules["thousandsSeparator"];
  ellipsis: TypographyRules["ellipsis"];
  titleCaseWords: string;
  spellingVariant: HouseStyle["spellingVariant"];
}

interface ProfileEditorState {
  baseProfile: StyleProfile;
  draftBaseProfile: StyleProfile;
  savedProfile: StyleProfile | null;
  /** Editable draft this editor is bound to, when the profile has a record. */
  recordId: string | null;
  profiles: StyleProfile[];
  history: StyleProfile[];
  values: ProfileFormValues;
  dirty: boolean;
  savedAt: string | null;
  fieldErrors: Record<string, string>;
  error: string | null;
}

interface ProfileValidation {
  candidate: StyleProfile;
  profile: StyleProfile | null;
  errors: Record<string, string>;
}

// The `term: replacement` parser lives in `settings/terminologyText` so the
// governance policy editor cannot ship a second, subtly different one.

/*
 * The four layout objects that used to live here are gone (S6).
 *
 * `sectionStyle` and `sectionHeadingStyle` were the D-5 defect in miniature: an
 * inline `fontSize: 20` that no theme token could reach, no stylesheet rule could
 * override on load order, and the lint guard did not catch — it bans colour
 * literals, and a font size is not a colour. The border had already been fixed
 * once, from a pasted `#edebe9` to `var(--tf-border)`, and the fix only reached
 * that one declaration because the other three lived in JavaScript where the
 * stylesheet could not see them.
 *
 * They are now `.tf-editor-panel`, `.tf-editor-grid` and `.tf-editor-actions` in
 * `taskpane.css`, so the type ramp (S7) can reach them and a theme can re-skin
 * them without a component change.
 */

function dropdownValue(optionValue: string | undefined): string | null {
  return typeof optionValue === "string" ? optionValue : null;
}

function parseLines(value: string): string[] {
  return value
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function profileToValues(profile: StyleProfile): ProfileFormValues {
  return {
    name: profile.name,
    emDash: profile.typography.emDash,
    enDashSpacing: profile.typography.enDashSpacing,
    doubleQuotes: profile.typography.doubleQuotes,
    singleQuotes: profile.typography.singleQuotes,
    apostrophes: profile.typography.apostrophes,
    decimalSeparator: profile.typography.decimalSeparator,
    thousandsSeparator: profile.typography.thousandsSeparator,
    ellipsis: profile.typography.ellipsis,
    titleCaseWords: profile.houseStyle.capitalization.titleCaseWords.join("\n"),
    spellingVariant: profile.houseStyle.spellingVariant,
  };
}

/**
 * Build the edited profile from the form values.
 *
 * The typography block is rebuilt from `baseProfile.typography` rather than
 * enumerated field by field, so a setting this form does not yet expose keeps
 * whatever the profile already had instead of being reset to the schema default
 * by an unrelated edit. That was a real failure mode once: adding a typography
 * field to the schema meant every save through this editor silently reverted it
 * until someone remembered to add a control for it.
 */
function buildCandidate(values: ProfileFormValues, baseProfile: StyleProfile): StyleProfile {
  return {
    ...baseProfile,
    name: values.name,
    typography: {
      ...baseProfile.typography,
      emDash: values.emDash,
      enDashSpacing: values.enDashSpacing,
      doubleQuotes: values.doubleQuotes,
      singleQuotes: values.singleQuotes,
      apostrophes: values.apostrophes,
      decimalSeparator: values.decimalSeparator,
      thousandsSeparator: values.thousandsSeparator,
      ellipsis: values.ellipsis,
    },
    houseStyle: {
      ...baseProfile.houseStyle,
      capitalization: {
        ...baseProfile.houseStyle.capitalization,
        titleCaseWords: parseLines(values.titleCaseWords),
      },
      spellingVariant: values.spellingVariant,
    },
  };
}

function fieldFromPath(path: readonly (string | number)[]): string {
  const [section, field, nestedField] = path;
  if (section === "houseStyle" && field === "capitalization" && nestedField !== undefined) {
    return `capitalization.${String(nestedField)}`;
  }
  return path.map(String).join(".");
}

function validateValues(values: ProfileFormValues, baseProfile: StyleProfile): ProfileValidation {
  const candidate = buildCandidate(values, baseProfile);
  const errors: Record<string, string> = {};

  const result = StyleProfileSchema.safeParse(candidate);
  if (!result.success) {
    result.error.issues.forEach((issue) => {
      const field = fieldFromPath(issue.path);
      if (!errors[field]) {
        errors[field] = issue.message;
      }
    });
  }

  return {
    candidate,
    profile: result.success ? result.data : null,
    errors,
  };
}

function initialContext(): ProfileEditorState {
  const state = loadState();
  const recordId = state.activeProfileId;
  const record = recordId ? loadProfileRecord(recordId) : null;
  const persisted = record ? effectiveProfile(record) : null;
  const profile =
    persisted ?? selectAllProfiles(state)[0] ?? createEmptyProfile("Untitled style profile");

  return {
    baseProfile: profile,
    draftBaseProfile: profile,
    savedProfile: persisted,
    recordId: record?.id ?? null,
    profiles: selectAllProfiles(state),
    // The audit trail is owned by the record; the editor only reads snapshots.
    history: record?.revisions.map((entry) => entry.profile) ?? [],
    values: profileToValues(profile),
    dirty: false,
    savedAt: null,
    fieldErrors: {},
    error: null,
  };
}

function sameEditableSnapshot(left: StyleProfile, right: StyleProfile): boolean {
  return diffProfiles(left, right).changedCount === 0;
}

/*
 * `option` is gone.
 *
 * It existed to build the `IDropdownOption` list for the Typography panel, which
 * moved into `DeterministicStyleSections` — there, a closed set is rendered by
 * `EnumSelect` as plain `[value, label]` pairs and needs no Fluent option object.
 * The House style panel's `TextField`s and `Toggle` never used it.
 */

export interface ProfileEditorProps {
  /** Called after a save so the page can refresh its own record state. */
  onRecordSaved?: (record: ProfileRecord) => void;
  /**
   * The probed capabilities, forwarded to the deterministic sections.
   *
   * They mark each section with whether *this* host can read the content it
   * governs. Passing `null` is the honest "not probed yet" state, and it was the
   * permanent answer here, so no section could ever carry its marking.
   */
  capabilities?: WordCapabilities | null;
}

function RevisionHistoryDisclosure({
  history,
  onRestore,
}: {
  history: readonly StyleProfile[];
  onRestore: (snapshot: StyleProfile) => void;
}): React.ReactNode {
  const styles = useEditorNoteStyles();
  return (
    <DisclosurePanel title="Revision history" className={styles.root}>
      <ul className="tf-editor-list">
        {history.map((snapshot, index) => (
          <li key={`${snapshot.id}-${snapshot.updatedAt}-${index}`}>
            {formatRevision(snapshot.revision)} — {new Date(snapshot.updatedAt).toLocaleString()}{" "}
            <Button onClick={() => onRestore(snapshot)}>
              {`Restore ${formatRevision(snapshot.revision)}`}
            </Button>
          </li>
        ))}
      </ul>
    </DisclosurePanel>
  );
}

export default function ProfileEditor({
  onRecordSaved,
  capabilities = null,
}: ProfileEditorProps = {}): React.ReactNode {
  const [context, setContext] = React.useState<ProfileEditorState>(initialContext);
  const { confirm, dialog } = useConfirmDialog();
  const {
    baseProfile,
    draftBaseProfile,
    savedProfile,
    recordId,
    profiles,
    history,
    values,
    savedAt,
    fieldErrors,
    error,
  } = context;
  const validation = validateValues(values, baseProfile);
  const draftProfile = validation.profile ?? validation.candidate;
  /*
   * `draftBaseProfile`, not `baseProfile`, when nothing is saved.
   *
   * `baseProfile` moves with the deterministic-section editor, so comparing a
   * draft against it makes an unsaved profile look clean the moment one of
   * those sections changes — and the edit is then unsaveable. `draftBaseProfile`
   * is the last persisted snapshot and only moves on save, reset or select.
   */
  const derivedDirty = !sameEditableSnapshot(draftProfile, savedProfile ?? draftBaseProfile);
  const savedMessage = savedAt !== null && error === null ? "Profile saved." : null;
  useShellAnnouncementOnChange(savedMessage);

  async function confirmDiscardChanges(): Promise<boolean> {
    if (!derivedDirty) return true;
    return confirm({
      title: "Discard unsaved profile changes?",
      message: "Your unsaved edits will be lost if you continue.",
      confirmLabel: "Discard changes",
      danger: true,
    });
  }

  function patch(partial: Partial<ProfileFormValues>): void {
    setContext((prev) => {
      const nextValues = { ...prev.values, ...partial };
      const nextValidation = validateValues(nextValues, prev.baseProfile);
      const nextDraft = nextValidation.profile ?? nextValidation.candidate;
      const nextDirty = !sameEditableSnapshot(
        nextDraft,
        prev.savedProfile ?? prev.draftBaseProfile,
      );
      return {
        ...prev,
        values: nextValues,
        dirty: nextDirty,
        savedAt: null,
        error: null,
        fieldErrors: nextValidation.errors,
      };
    });
  }

  /**
   * Apply a change to the four deterministic sections.
   *
   * Written to `baseProfile` and then re-projected through `profileToValues`,
   * rather than patched into the form state directly. That is what makes the
   * section editor and the named controls below it two *views of one record*:
   * a term typed in either place is in the same object, and a save carries
   * whichever the user touched last. Patching the form state directly would
   * have left the two views able to disagree, and whichever was saved would
   * silently win.
   */
  function patchDeterministicSections(next: DeterministicStyleProfile): void {
    setContext((prev) => {
      /*
       * Built from the *current values*, not from `prev.baseProfile`.
       *
       * `patch` writes the flat controls into `values` and leaves `baseProfile`
       * alone, so merging onto `baseProfile` silently reverted every typography
       * and house-style edit the user had typed but not saved. Rebuilding through
       * `buildCandidate` keeps those edits and replaces only the four deterministic
       * sections the caller actually changed.
       */
      const fromValues = buildCandidate(prev.values, prev.baseProfile);
      const merged: StyleProfile = {
        ...fromValues,
        language: next.language,
        typography: next.typography,
        formatting: next.formatting,
        structure: next.structure,
      };
      const nextValues = profileToValues(merged);
      const nextValidation = validateValues(nextValues, merged);
      const nextDraft = nextValidation.profile ?? nextValidation.candidate;
      const nextDirty = !sameEditableSnapshot(
        nextDraft,
        prev.savedProfile ?? prev.draftBaseProfile,
      );
      return {
        ...prev,
        baseProfile: merged,
        values: nextValues,
        dirty: nextDirty,
        savedAt: null,
        error: null,
        fieldErrors: nextValidation.errors,
      };
    });
  }

  async function reset(): Promise<void> {
    if (!(await confirmDiscardChanges())) return;
    setContext((prev) => ({
      ...prev,
      baseProfile: prev.draftBaseProfile,
      values: profileToValues(prev.draftBaseProfile),
      dirty: false,
      savedAt: null,
      fieldErrors: {},
      error: null,
    }));
  }

  async function createNewProfile(): Promise<void> {
    if (!(await confirmDiscardChanges())) return;
    const profile = createEmptyProfile("Untitled style profile");
    setContext((prev) => ({
      ...prev,
      baseProfile: profile,
      draftBaseProfile: profile,
      savedProfile: null,
      // Detach from the previously selected record: the first save of this new
      // profile must create a record, never update the one that was open.
      recordId: null,
      profiles: prev.profiles,
      history: [],
      values: profileToValues(profile),
      dirty: false,
      savedAt: null,
      fieldErrors: {},
      error: null,
    }));
  }

  async function selectProfile(profileId: string): Promise<void> {
    const record = loadProfileRecord(profileId);
    const selected = record ? effectiveProfile(record) : null;
    if (!selected) {
      return;
    }
    if (selected.id === recordId || !(await confirmDiscardChanges())) return;
    setActiveProfile(selected.id);
    setContext((prev) => ({
      ...prev,
      baseProfile: selected,
      draftBaseProfile: selected,
      savedProfile: selected,
      recordId: record?.id ?? null,
      history: record?.revisions.map((entry) => entry.profile) ?? [],
      values: profileToValues(selected),
      dirty: false,
      savedAt: null,
      fieldErrors: {},
      error: null,
    }));
  }

  async function restoreHistorySnapshot(snapshot: StyleProfile): Promise<void> {
    if (!(await confirmDiscardChanges())) return;
    setContext((prev) => {
      // Restore content only. The revision number is assigned by the record when
      // the draft is saved, so loading an old snapshot as an unsaved draft can
      // never forge a revision, and VersionDiff shows content changes alone.
      const latest = prev.savedProfile ?? prev.draftBaseProfile;
      const restored: StyleProfile = {
        ...snapshot,
        id: latest.id,
        revision: latest.revision,
        createdAt: latest.createdAt,
        measured: latest.measured,
        sourceSampleIds: latest.sourceSampleIds,
      };
      return {
        ...prev,
        baseProfile: restored,
        values: profileToValues(restored),
        dirty: !sameEditableSnapshot(restored, prev.savedProfile ?? prev.baseProfile),
        savedAt: null,
        fieldErrors: {},
        error: null,
      };
    });
  }

  function save(): void {
    if (!validation.profile) {
      setContext((prev) => ({
        ...prev,
        error: "Resolve the profile validation errors before saving.",
      }));
      return;
    }

    if (!context.dirty && !derivedDirty) {
      return;
    }

    const updatedAt = new Date().toISOString();
    const recordId = context.recordId;
    let record = recordId ? loadProfileRecord(recordId) : null;

    if (!record) {
      // No record yet: the first save creates one, so the profile always has a
      // revision audit trail from the moment it exists. `createProfileRecord`
      // persists it, so saving again here would write the record twice.
      record = createProfileRecord(validation.profile.name, updatedAt, validation.profile);
    } else {
      record = updateDraft(record, validation.profile, updatedAt).record;
      saveProfileRecord(record);
    }
    setActiveProfile(record.id);
    onRecordSaved?.(record);

    const profile = record.draft ?? effectiveProfile(record);
    if (!profile) return;

    setContext((prev) => ({
      ...prev,
      baseProfile: profile,
      draftBaseProfile: profile,
      savedProfile: profile,
      recordId: record?.id ?? null,
      profiles: selectAllProfiles(loadState()),
      history: record?.revisions.map((entry) => entry.profile) ?? [],
      values: profileToValues(profile),
      dirty: false,
      savedAt: updatedAt,
      fieldErrors: {},
      error: null,
    }));
  }

  function renderMessageBar(): React.ReactNode {
    if (error) {
      // Assertive: a refused save needs immediate attention.
      return (
        <MessageBar intent="error" role="alert">
          <span data-testid="profile-editor-error">{error}</span>
        </MessageBar>
      );
    }
    if (savedMessage !== null) {
      return (
        <MessageBar intent="success">
          <span data-testid="profile-editor-success">{savedMessage}</span>
        </MessageBar>
      );
    }
    return null;
  }

  const revision: Revision = baseProfile.revision;
  const hasHistory = history.length > 0;
  const historyCount = history.length;
  const saveSummaryId = "profile-editor-save-summary";

  return (
    <div>
      {dialog}
      {/*
        No heading here.

        The editor used to open with its own `<h1>Style Profile</h1>`, directly
        under the page's `<h1>Deterministic Style Profile</h1>`. Two competing
        h1s on one screen, the second naming the same thing less precisely, and
        a page header that is the one the navigation and the tests address. The
        page owns the heading; a component embedded in it does not add another.
      */}
      <p className="tf-sub">{SECTION_COPY["deterministicStyle.editor"].thesis}</p>

      {recordId === null ? (
        <MessageBar intent="info">
          This profile is not saved yet. Edit its name or a rule to enable Save draft; saving
          creates and activates it.
        </MessageBar>
      ) : null}

      {renderMessageBar()}

      {derivedDirty ? (
        <MessageBar intent="warning">
          Unsaved changes. Resetting, restoring, switching, or starting another profile will discard
          them.
        </MessageBar>
      ) : null}

      {/*
        Status and the non-commit actions sit above the workspace they affect,
        rather than beside Save. The primary progression lives in the sticky bar
        below, so the first viewport carries the state and a way out before the
        form.
      */}
      <div className="tf-editor-actions tf-editor-actions-spaced">
        <Button
          onClick={() => void reset()}
          disabled={!derivedDirty}
          aria-describedby={!derivedDirty ? saveSummaryId : undefined}
        >
          Reset changes
        </Button>
        <Button onClick={() => void createNewProfile()}>New profile</Button>
      </div>

      <div className="tf-editor-actions tf-editor-actions-spaced">
        <Field label="Saved profiles" hint="Selecting a saved profile makes it active for review.">
          <Dropdown
            value={profiles.find((item) => item.id === baseProfile.id)?.name ?? ""}
            selectedOptions={[baseProfile.id]}
            onOptionSelect={(_event, data) => {
              const nextValue = dropdownValue(data.optionValue);
              if (nextValue) {
                void selectProfile(nextValue);
              }
            }}
          >
            {profiles.map((item) => (
              <Option key={item.id} value={item.id}>
                {`${item.name} ${formatRevision(item.revision)}`}
              </Option>
            ))}
          </Dropdown>
        </Field>
        <Field label="Profile name" required validationMessage={fieldErrors.name ?? ""}>
          <Input value={values.name} onChange={(_event, data) => patch({ name: data.value })} />
        </Field>
        <Field label="Revision" hint="Assigned automatically when a draft is saved.">
          <Input disabled readOnly value={formatRevision(revision)} />
        </Field>
      </div>

      {/*
        One place that talks about revisions.

        The revision number, the count of recorded revisions, and the history
        list were three separate statements of the same fact, in three places,
        with the count and the number disagreeing in wording. They are now one
        disclosure: the sentence carries the state, the list carries the
        history, and the field above carries the number.
      */}
      <p className="tf-sub tf-editor-note">
        {hasHistory
          ? `${historyCount} revision(s) recorded. Saving assigns the next revision.`
          : "No revisions yet — save to record the first revision."}
      </p>
      {hasHistory && (
        <RevisionHistoryDisclosure history={history} onRestore={restoreHistorySnapshot} />
      )}

      {/*
        Measured style and Semantic style are not shown here.

        Both were rendered as read-only definition lists, which made the
        deterministic tab look like it owned a semantic profile and a metrics
        view it cannot edit and does not own. The Semantic tab displays the
        measured values and hosts the editable semantic editor; the Governance
        Policy tab decides which rules may be applied without asking.

        The values are still carried, not dropped: `buildCandidate` spreads
        `baseProfile`, so a deterministic edit here cannot reset the learned
        tone, voice, vocabulary or metrics. This note says so, because a
        section that disappeared with no explanation reads as data loss.
      */}
      <p className="tf-sub tf-editor-note">
        {baseProfile.sourceSampleIds.length === 0
          ? "No samples linked."
          : `${baseProfile.sourceSampleIds.length} sample(s) linked.`}{" "}
        Measured style and semantic style are on the Semantic tab; saving here changes neither.
      </p>

      {/*
        Spec §21. The four deterministic sections as collapsible blocks, each
        marked with whether *this* Word host can read the content it governs.

        This is the sole editor for these four sections. It patches the same
        draft that the surrounding profile fields save.
      */}
      <DeterministicStyleSections
        profile={{
          language: draftProfile.language,
          typography: draftProfile.typography,
          formatting: draftProfile.formatting,
          structure: draftProfile.structure,
        }}
        capabilities={capabilities}
        onChange={(next) => patchDeterministicSections(next)}
      />
      {/*
       * The "Capital case defaults" panel is gone (E7/ADR-0129).
       *
       * It held four controls. Two — preferred terminology and banned terms — were
       * a *second* editor for fields the Language section already owned, in a
       * lossy format: a line can express a substitution and none of `severity`,
       * `caseSensitive`, `wholeWord` or `scope`. The third, a "sentence case"
       * toggle, was deleted after Phase 7 verified its findings were filtered out
       * by the registry. The last, "Title-case words", is the legacy field
       * `houseStyle.capitalization.titleCaseWords`: E7 deleted its rule and its
       * category, and `language.capitalisation.properNouns` — edited under
       * Language → Capitalisation — is its one owner now.
       *
       * The value is deliberately left out of the *controls* but kept in
       * `ProfileFormValues` and written back unchanged on save, exactly as
       * `spellingVariant` is: a profile authored before the rule was removed must
       * not have its list silently reset. The resolver folds it into `properNouns`
       * so it keeps producing findings, and the diff entry carries it as "legacy".
       */}
      {/*
       * No spelling-variant control, deliberately (spec §4.3).
       *
       * A control for it would be a promise the product does not keep: the field
       * round-trips through the form and is written back unchanged, but no rule
       * reads it, so choosing "en-GB" changes nothing a user can observe.
       */}

      <VersionDiff savedProfile={savedProfile} currentProfile={validation.profile} />

      <StickyActionBar
        summaryId={saveSummaryId}
        summary={
          derivedDirty ? "Saving assigns the next draft revision." : "No unsaved changes to save."
        }
      >
        <Button
          appearance="primary"
          onClick={save}
          disabled={!derivedDirty}
          aria-describedby={!derivedDirty ? saveSummaryId : undefined}
        >
          Save draft
        </Button>
      </StickyActionBar>
    </div>
  );
}
