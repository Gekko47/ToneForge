import { describe, expect, it } from "vitest";
import {
  createRecord,
  editableProfile,
  effectiveProfile,
  newProfileId,
  type ProfileRecord,
} from "../../../../src/core/domain/ProfileRecord";
import {
  goBackTo,
  hasUnusedDraft,
  putInUse,
  renameRecord,
  saveEdit,
  undoEdits,
} from "../../../../src/core/domain/profileVersions";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";

const NOW = "2026-01-01T00:00:00.000Z";

function banning(word: string, from: StyleProfile = createEmptyProfile("House")): StyleProfile {
  return {
    ...from,
    language: {
      ...from.language,
      bannedTerms: [word],
    },
  };
}

const banned = (profile: StyleProfile | null): string[] => profile?.language.bannedTerms ?? [];

const fresh = (): ProfileRecord =>
  createRecord(newProfileId(), "House", NOW, createEmptyProfile("House"));

const edit = (record: ProfileRecord, word: string, own: number | null = null): ProfileRecord =>
  saveEdit(record, banning(word, editableProfile(record)!), NOW, own);

describe("using, undoing and going back (UX-P6, UX-P7)", () => {
  it.each([
    ["never published", fresh()],
    ["already in use", putInUse(fresh(), NOW)],
  ])("keeps an edit away from reviews until it is used: %s", (_name, start) => {
    const edited = edit(start, "very");
    expect(banned(effectiveProfile(edited))).toEqual([]);
    expect(banned(editableProfile(edited))).toEqual(["very"]);
    expect(hasUnusedDraft(edited)).toBe(true);

    const used = putInUse(edited, NOW);
    expect(banned(effectiveProfile(used))).toEqual(["very"]);
    expect(hasUnusedDraft(used)).toBe(false);
  });

  it("gives one visit's edits one revision", () => {
    const first = edit(putInUse(fresh(), NOW), "very");
    const second = edit(first, "really", first.draft!.revision);
    expect(second.draft!.revision).toBe(first.draft!.revision);
    expect(edit(second, "quite").draft!.revision).toBeGreaterThan(second.draft!.revision);
  });

  it("undoes to what is in use, and does nothing when nothing changed", () => {
    const used = putInUse(edit(fresh(), "very"), NOW);
    expect(banned(editableProfile(undoEdits(edit(used, "really"), NOW)))).toEqual(["very"]);
    expect(undoEdits(used, NOW)).toBe(used);
  });

  it("uses an earlier version at once, and edits made after start from it", () => {
    const one = putInUse(edit(fresh(), "one"), NOW);
    const two = putInUse(edit(one, "two"), NOW);
    const back = goBackTo(edit(two, "three"), one.activePublishedRevision!, NOW);
    expect(banned(effectiveProfile(back))).toEqual(["one"]);
    expect(banned(editableProfile(back))).toEqual(["one"]);
    expect(hasUnusedDraft(back)).toBe(false);
  });

  it("goes back to changes that were never used", () => {
    const edited = edit(putInUse(fresh(), NOW), "lost");
    const revision = edited.draft!.revision;
    const back = goBackTo(undoEdits(edited, NOW), revision, NOW);
    expect(banned(effectiveProfile(back))).toEqual(["lost"]);
  });

  it("renames at once, without a version, even beside unused edits", () => {
    const edited = edit(putInUse(fresh(), NOW), "very");
    const renamed = renameRecord(edited, "  Delay ", NOW);
    expect(renamed.nextRevision).toBe(edited.nextRevision);
    expect(effectiveProfile(renamed)?.name).toBe("Delay");
    expect(editableProfile(renamed)?.name).toBe("Delay");
    expect(banned(effectiveProfile(renamed))).toEqual([]);
    expect(() => renameRecord(edited, " ", NOW)).toThrow(/needs a name/);
  });
});
