import { describe, expect, it } from "vitest";
import { diffProfiles, formatChangelog } from "../../../src/style/versioning";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../src/core/domain/StyleProfile";

function withVariants(profile: StyleProfile, variants: unknown): StyleProfile {
  return { ...profile, variants: variants as StyleProfile["variants"] };
}

describe("diffProfiles", () => {
  it("reports no changes when profiles are identical", () => {
    const profile = createEmptyProfile("Same");
    const diff = diffProfiles(profile, { ...profile });
    expect(diff.changedCount).toBe(0);
    expect(diff.changes).toHaveLength(0);
  });

  it("reports changed scalar fields", () => {
    const from = createEmptyProfile("Saved profile");
    const to = StyleProfileSchema.parse({
      ...from,
      name: "Edited profile",
      semantic: { ...from.semantic, tone: { ...from.semantic.tone, primary: "persuasive" } },
    });
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(2);
    const fields = diff.changes.map((c) => c.field);
    expect(fields).toContain("Profile name");
    expect(fields).toContain("Tone");
    const nameChange = diff.changes.find((c) => c.field === "Profile name");
    expect(nameChange?.from).toBe("Saved profile");
    expect(nameChange?.to).toBe("Edited profile");
  });

  it("reports array and record changes", () => {
    /*
     * Wording moved to `language` (ADR-0110), and the house-style copy is gone
     * (ND-13). The diff entries moved with it, which is what keeps a terminology
     * edit visible in the changelog rather than silently untracked.
     */
    const from = createEmptyProfile("Saved profile");
    const to = {
      ...from,
      language: {
        ...from.language,
        bannedTerms: ["utilize"],
        terminology: [
          {
            id: "term-1",
            source: "client",
            replacement: "customer",
            caseSensitive: false,
            wholeWord: true,
            severity: "advisory" as const,
            scope: {},
          },
        ],
      },
    };
    const diff = diffProfiles(from, to);
    const fields = diff.changes.map((c) => c.field);
    expect(fields).toContain("Banned terms");
    expect(fields).toContain("Preferred terminology");
    expect(fields.filter((field) => field === "Preferred terminology")).toHaveLength(1);
    expect(fields).not.toContain("Language");
    const banned = diff.changes.find((c) => c.field === "Banned terms");
    expect(banned?.from).toBe("None");
    expect(banned?.to).toBe("utilize");
  });

  it.each([
    ["Em dash", { emDash: "hyphen" }],
    ["En dash spacing", { enDashSpacing: "tight" }],
    ["Double quotes", { doubleQuotes: "straight" }],
    ["Single quotes", { singleQuotes: "straight" }],
    ["Apostrophes", { apostrophes: "straight" }],
    ["Decimal separator", { decimalSeparator: "comma" }],
    ["Thousands separator", { thousandsSeparator: "comma" }],
    ["Ellipsis", { ellipsis: "three-dots" }],
    ["Normalise whitespace", { normaliseWhitespace: false }],
    ["Flag tabs", { flagTabs: false }],
    ["Non-breaking space", { nonBreakingSpace: "preserve" }],
    ["Slash spacing", { slashSpacing: "spaced" }],
    ["Space before parenthesis", { spaceBeforeParenthesis: true }],
    ["Space after hyphen", { spaceAfterHyphen: true }],
  ] as const)("reports a change to %s with a nonzero count", (label, overrides) => {
    const from = createEmptyProfile("Saved profile");
    const to = StyleProfileSchema.parse({
      ...from,
      typography: { ...from.typography, ...overrides },
    });
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBeGreaterThan(0);
    expect(diff.changes.map((change) => change.field)).toContain(label);
  });

  it("reports a change to the retained spelling-variant metadata", () => {
    /*
     * No rule reads `houseStyle.spellingVariant` — spec §4.3 removed the
     * scanner and kept the value — so it was dropped from the diff as well. That
     * made a field the user can still edit invisible to the revision changelog,
     * which is indistinguishable from the editor failing to save it. The entry
     * is a diff record, not a claim that a rule consumes the field.
     */
    const from = createEmptyProfile("Saved profile");
    const to = {
      ...from,
      houseStyle: { ...from.houseStyle, spellingVariant: "au" as const },
    };

    const fields = diffProfiles(from, to).changes.map((change) => change.field);
    expect(fields).toContain("Spelling variant");
  });

  it("ignores measured metrics because they are derived", () => {
    const from = createEmptyProfile("Saved profile");
    const to = {
      ...from,
      measured: {
        ...from.measured,
        avgSentenceLength: 22,
        sampleWordCount: 500,
      },
    };
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(0);
  });

  it("ignores the revision number because it is assigned, not authored", () => {
    const from = createEmptyProfile("Saved profile", 3);
    const to = { ...from, revision: 4 };
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(0);
  });

  it("records the from and to revisions", () => {
    const from = createEmptyProfile("Saved", 3);
    const to = { ...from, revision: 4 };
    const diff = diffProfiles(from, to);
    expect(diff.fromRevision).toBe(3);
    expect(diff.toRevision).toBe(4);
  });
});

describe("formatChangelog", () => {
  it("returns a no-change message when nothing changed", () => {
    const profile = createEmptyProfile("Same", 2);
    const diff = diffProfiles(profile, { ...profile });
    expect(formatChangelog(diff)).toBe("No changes between revision 2 and revision 2.");
  });

  it("formats changed fields as a list", () => {
    const from = createEmptyProfile("Saved profile", 2);
    const to = { ...from, name: "Edited profile" };
    const diff = diffProfiles(from, to);
    const changelog = formatChangelog(diff);
    expect(changelog).toContain("Profile changes from revision 2 to revision 2:");
    expect(changelog).toContain("- Profile name: Saved profile -> Edited profile");
  });
});

describe("variant diffing (D18)", () => {
  it("treats absent vs absent and absent vs all-default sparse as equal", () => {
    const absent = createEmptyProfile("Variants absent");
    expect(diffProfiles(absent, { ...absent }).changedCount).toBe(0);
    const defaultSparse = withVariants(absent, {});
    const diff = diffProfiles(absent, defaultSparse);
    expect(diff.changedCount).toBe(0);
    expect(diff.changes).toEqual([]);
  });

  it("names an added non-default section and reports Style variants once", () => {
    const from = createEmptyProfile("Variants added");
    const to = withVariants(from, { units: { systemMix: true } });
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(1);
    const change = diff.changes[0]!;
    expect(change.field).toBe("Style variants");
    expect(change.to).toContain("Added: units");
    expect(formatChangelog(diff)).toContain("Style variants");
  });

  it("names a changed field inside an existing section", () => {
    const base = createEmptyProfile("Variants changed");
    const from = withVariants(base, { units: { systemMix: true } });
    const to = withVariants(base, { units: { systemMix: false } });
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(1);
    expect(diff.changes[0]?.field).toBe("Style variants");
    expect(diff.changes[0]?.to).toContain("Changed: units.systemMix");
  });

  it("names a removed section when its last field is removed", () => {
    const base = createEmptyProfile("Variants removed");
    const from = withVariants(base, { units: { systemMix: true } });
    const to = withVariants(base, {});
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(1);
    expect(diff.changes[0]?.to).toContain("Removed: units");
  });

  it("summarises added, changed and removed sections together", () => {
    const base = createEmptyProfile("Variants summary");
    const from = withVariants(base, {
      units: { systemMix: true },
      citation: { style: "numeric" },
    });
    const to = withVariants(base, {
      numbers: { separator: "comma" },
      units: { systemMix: false },
    });
    const change = diffProfiles(from, to).changes[0]!;
    expect(change.to).toContain("Added: numbers");
    expect(change.to).toContain("Changed: units.systemMix");
    expect(change.to).toContain("Removed: citation");
  });

  it("reports a 200-exception spelling change as one summary entry, not 200", () => {
    const base = createEmptyProfile("Variants spelling");
    const before = Array.from({ length: 199 }, (_unused, index) => `word-${index}`);
    const after = Array.from({ length: 200 }, (_unused, index) => `word-${index}`);
    const from = withVariants(base, { spelling: { exceptions: before } });
    const to = withVariants(base, { spelling: { exceptions: after } });
    const diff = diffProfiles(from, to);
    expect(diff.changedCount).toBe(1);
    const change = diff.changes[0]!;
    expect(change.field).toBe("Style variants");
    expect(change.from).toContain("199 items");
    expect(change.to).toContain("200 items");
    expect(change.to).toContain("Changed: spelling.exceptions");
    const changelog = formatChangelog(diff);
    expect(changelog).toContain("Style variants");
    expect(changelog).not.toContain("word-199");
  });
});
