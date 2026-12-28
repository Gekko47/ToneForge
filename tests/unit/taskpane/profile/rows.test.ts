import { describe, expect, it } from "vitest";
import { createExpertReportProfile } from "../../../../src/core/domain/expertReportProfile";
import { withTone } from "../../../../src/core/domain/profileHalves";
import {
  createRecord,
  editableProfile,
  newProfileId,
} from "../../../../src/core/domain/ProfileRecord";
import {
  goBackTo,
  putInUse,
  saveEdit,
  undoEdits,
} from "../../../../src/core/domain/profileVersions";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import { VARIANT_SETTING_DESCRIPTORS } from "../../../../src/taskpane/components/variantSettingDescriptors";
import { profileHistory } from "../../../../src/taskpane/profile/history";
import { changedRows, takeRows } from "../../../../src/taskpane/profile/rowChanges";
import { PROFILE_ROWS, profileRow } from "../../../../src/taskpane/profile/rows";
import { descriptorsOf } from "../../../../src/taskpane/profile/StyleRows";

const NOW = "2026-01-01T00:00:00.000Z";

/** Settings kept for old profiles, or worked out from another, with no control of their own. */
const NO_ROW = ["semantic.schemaVersion", "semantic.legacyV1"];

function leaves(value: unknown, path: string): string[] {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, inner]) => leaves(inner, `${path}.${key}`))
    : [path];
}

describe("profile rows (UX-P4, UX-P5)", () => {
  it("gives every setting one row, so no change goes uncounted", () => {
    const profile = createExpertReportProfile();
    const halves = ["language", "typography", "formatting", "structure", "variants", "semantic"];
    const paths = halves.flatMap((half) => leaves(profile[half as keyof StyleProfile], half));
    const owners = (path: string): string[] =>
      PROFILE_ROWS.filter(({ paths: owned }) =>
        owned.some((own) => path === own || path.startsWith(`${own}.`)),
      ).map(({ id }) => id);
    const wrong = paths
      .filter((path) => !NO_ROW.includes(path))
      .filter((path) => owners(path).length !== 1);
    expect(wrong).toEqual([]);
  });

  it("puts every check of a document with itself in exactly one row", () => {
    const placed = PROFILE_ROWS.flatMap(({ id }) => descriptorsOf(id).map((entry) => entry.id));
    expect([...placed].sort()).toEqual(VARIANT_SETTING_DESCRIPTORS.map(({ id }) => id).sort());
  });

  it("says each value in a few words", () => {
    const report = createExpertReportProfile();
    const values = Object.fromEntries(PROFILE_ROWS.map(({ id, value }) => [id, value(report)]));
    expect(values).toMatchObject({
      "language-terminology": "Not set",
      "language-spelling": "British, 1 chosen form",
      "language-dates": "31 May 2026",
      "language-numbers": "1,234.5, 10%",
    });
    Object.values(values).forEach((value) => expect(value.length).toBeLessThanOrEqual(48));
  });

  it("names what differs, and calls a half that was added one change", () => {
    const report = createExpertReportProfile();
    const comma = {
      ...report,
      variants: { ...report.variants, punctuation: { serialComma: "serial" as const } },
    };
    expect(changedRows(report, comma)).toEqual([
      { id: "language-lists", title: "Lists", from: "Not set", to: "a, b, and c" },
    ]);
    expect(changedRows(report, structuredClone(report))).toEqual([]);
    expect(
      changedRows(report, withTone(report, report.semantic)).map(({ title }) => title),
    ).toEqual(["Tone"]);
  });

  it("takes only the rows that are kept", () => {
    const base = createEmptyProfile("Voice", 1, "semantic");
    const learned = structuredClone(base);
    learned.semantic.notes = ["Learned"];
    learned.semantic.technicality.density = "high";
    const next = takeRows(base, learned, new Set(["tone-technicality"]));
    expect(next.semantic.technicality.density).toBe("high");
    expect(next.semantic.notes).toEqual([]);
    expect(base.semantic.technicality.density).not.toBe("high");
  });

  it("refuses a row that does not exist", () => {
    expect(() => profileRow("nothing")).toThrow(/Unknown profile row/);
  });
});

describe("history (UX-P8)", () => {
  const withLocale = (profile: StyleProfile, locale: "en-US" | "en-GB"): StyleProfile => ({
    ...profile,
    language: { ...profile.language, locale },
  });

  it("lists versions newest first, with what changed and which is in use", () => {
    const first = putInUse(
      createRecord(newProfileId(), "House", NOW, createExpertReportProfile()),
      NOW,
    );
    const second = putInUse(
      saveEdit(first, withLocale(editableProfile(first)!, "en-US"), NOW),
      NOW,
    );
    const entries = profileHistory(second);
    expect(entries.map(({ inUse }) => inUse)).toEqual([true, false]);
    expect(entries[0]!.changes).toMatchObject([
      { title: "Spelling", from: "British, 1 chosen form", to: "American, 1 chosen form" },
    ]);
    expect(entries[1]!.changes).toEqual([]);

    const back = goBackTo(second, first.activePublishedRevision!, NOW);
    expect(profileHistory(back).map(({ inUse }) => inUse)).toEqual([false, true]);
  });

  it("keeps changes that were never used, marked as such", () => {
    const first = putInUse(
      createRecord(newProfileId(), "House", NOW, createExpertReportProfile()),
      NOW,
    );
    const edited = saveEdit(first, withLocale(editableProfile(first)!, "en-US"), NOW);
    const [latest, ...rest] = profileHistory(undoEdits(edited, NOW));
    expect(latest).toMatchObject({ used: false, inUse: false });
    expect(rest).toHaveLength(1);
  });
});
