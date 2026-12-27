import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ABBREVIATIONS_ADAPTER,
  CAPITALISATION_ADAPTER,
  NUMBER_DATE_ADAPTER,
  TYPOGRAPHY_ADAPTER,
  UNIT_VARIANTS_ADAPTER,
  buildResolution,
  collectVariantTally,
  summariseGroups,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
} from "../../../../src/rules/variants";
import { applyProfilePatch } from "../../../../src/core/domain/StyleProfileVariants";
import {
  effectiveProfile,
  publishDraft,
  updateDraft,
} from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import {
  createProfileRecord,
  loadProfileRecord,
  saveState,
  saveProfileRecord,
  setActiveProfile,
  loadState,
} from "../../../../src/core/state/persistence";
import { applyProfileAdoptionPatch } from "../../../../src/core/state/profileAdoption";
import { selectActiveProfile } from "../../../../src/core/state/profileSelectors";
import { makeNode, makeRuleContext } from "./fixtures";

function fixture(text: string) {
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
  const tally = collectVariantTally(ruleContext, VARIANT_SCANNERS);
  const groups = summariseGroups(tally, VARIANT_ADAPTERS, ruleContext.policy);
  return { groups, occurrences: tally.occurrences };
}

function groupFor(groups: ReturnType<typeof fixture>["groups"], groupKey: string) {
  const group = groups.find((entry) => entry.groupKey === groupKey);
  if (group === undefined) throw new Error(`missing group ${groupKey}`);
  return group;
}

describe("variant profile patches", () => {
  it("maps typography forms to existing profile fields and serial comma to variants", () => {
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("straight", "typography:double-quotes")).toEqual({
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("curly", "typography:apostrophes")).toEqual({
      path: ["typography", "apostrophes"],
      value: "curly",
    });
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("three-dots", "typography:ellipsis")).toEqual({
      path: ["typography", "ellipsis"],
      value: "three-dots",
    });
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("serial", "typography:serial-comma")).toEqual({
      path: ["variants", "punctuation", "serialComma"],
      value: "serial",
    });
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("nonSerial", "typography:serial-comma")).toEqual({
      path: ["variants", "punctuation", "serialComma"],
      value: "nonSerial",
    });
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("double", "typography:outer-quotes")).toBeNull();
    expect(TYPOGRAPHY_ADAPTER.profilePatch?.("straight")).toBeNull();
  });

  it("maps numbers forms to existing profile fields and refuses unexpressible forms", () => {
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("comma", "numbers:separator-thousands")).toEqual({
      path: ["typography", "thousandsSeparator"],
      value: "comma",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("dot", "numbers:separator-decimal")).toEqual({
      path: ["typography", "decimalSeparator"],
      value: "dot",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("12h", "numbers:time")).toEqual({
      path: ["language", "time", "format"],
      value: "12",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("24h", "numbers:time")).toEqual({
      path: ["language", "time", "format"],
      value: "24",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("en-dash", "numbers:range")).toEqual({
      path: ["language", "numbers", "rangeStyle"],
      value: "enDash",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("spaced", "numbers:percent-spacing")).toEqual({
      path: ["language", "numbers", "percentageSpacing"],
      value: "space",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("currency-symbol", "numbers:currency")).toEqual({
      path: ["language", "currency", "representation"],
      value: "symbol",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("iso-code", "numbers:currency")).toEqual({
      path: ["language", "currency", "representation"],
      value: "code",
    });
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("dot", "numbers:separator-thousands")).toBeNull();
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("iso", "numbers:date")).toBeNull();
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("spelled", "numbers:currency")).toBeNull();
    expect(NUMBER_DATE_ADAPTER.profilePatch?.("plain", "numbers:time-meridiem")).toBeNull();
  });

  it("maps unit spacing and heading capitalisation, and leaves other groups unavailable", () => {
    expect(UNIT_VARIANTS_ADAPTER.profilePatch?.("spaced", "units:kilometre:spacing")).toEqual({
      path: ["language", "units", "valueSpacing"],
      value: "space",
    });
    expect(UNIT_VARIANTS_ADAPTER.profilePatch?.("unspaced", "units:kilometre:spacing")).toEqual({
      path: ["language", "units", "valueSpacing"],
      value: "tight",
    });
    expect(UNIT_VARIANTS_ADAPTER.profilePatch?.("symbol", "units:kilometre")).toBeNull();
    expect(UNIT_VARIANTS_ADAPTER.profilePatch?.("metric", "units:system")).toBeNull();

    expect(CAPITALISATION_ADAPTER.profilePatch?.("title", "capitalisation:heading:level1")).toEqual(
      {
        path: ["language", "capitalisation", "headingCase"],
        value: "title",
      },
    );
    expect(
      CAPITALISATION_ADAPTER.profilePatch?.("sentence", "capitalisation:heading:level1"),
    ).toEqual({
      path: ["language", "capitalisation", "headingCase"],
      value: "sentence",
    });
    expect(
      CAPITALISATION_ADAPTER.profilePatch?.("mixed", "capitalisation:recurring:term"),
    ).toBeNull();
    expect(ABBREVIATIONS_ADAPTER.profilePatch).toBeUndefined();
  });

  it("maps a dominant serial or non-serial form through buildResolution with no findings", () => {
    const nonSerialText =
      "We need apples, pears and bananas. We bought apples, pears and bananas. We want plums, figs, and dates.";
    const sentence = fixture(nonSerialText);
    const serialGroup = groupFor(sentence.groups, "typography:serial-comma");
    expect(serialGroup.dominant).toBe("nonSerial");
    expect(serialGroup.resolutions.find((option) => option.id === "update_profile")).toMatchObject({
      available: true,
    });
    const resolution = buildResolution(serialGroup, "update_profile", sentence.occurrences);
    expect(resolution.findings).toEqual([]);
    expect(resolution.manual).toEqual([]);
    expect(resolution.profilePatch).toEqual({
      path: ["variants", "punctuation", "serialComma"],
      value: "nonSerial",
    });

    const serialText =
      "We need apples, pears, and bananas. We bought apples, pears, and bananas. We want plums, figs and dates.";
    const serialFixture = fixture(serialText);
    const serial = groupFor(serialFixture.groups, "typography:serial-comma");
    expect(serial.dominant).toBe("serial");
    expect(
      buildResolution(serial, "update_profile", serialFixture.occurrences).profilePatch,
    ).toEqual({ path: ["variants", "punctuation", "serialComma"], value: "serial" });
  });

  it("keeps update_profile unavailable for abbreviations and unexpressible groups", () => {
    const abbreviation = fixture(
      "Content Management System (CMS) stores records. The Content Management System (CMS) is audited.",
    );
    const group = abbreviation.groups.find((entry) => entry.family === "abbreviations");
    expect(group).toBeDefined();
    const option = group!.resolutions.find((entry) => entry.id === "update_profile");
    expect(option).toMatchObject({
      available: false,
      unavailableReason: "The profile cannot express this preference yet",
    });
    expect(
      buildResolution(group!, "update_profile", abbreviation.occurrences).profilePatch,
    ).toBeUndefined();

    const dateText = "The review is due on 2026-12-25, on 2026-12-26 and on 25 December 2026.";
    const dateFixture = fixture(dateText);
    const dateGroup = groupFor(dateFixture.groups, "numbers:date");
    expect(dateGroup.dominant).toBe("iso");
    expect(dateGroup.resolutions.find((entry) => entry.id === "update_profile")).toMatchObject({
      available: false,
      unavailableReason: "The profile cannot express this preference yet",
    });
  });
});

describe("applyProfilePatch", () => {
  it("writes non-variant fields and removes variant fields that return to default", () => {
    const base = createEmptyProfile("Patch test");
    const quoted = applyProfilePatch(base, {
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
    expect(quoted.typography.doubleQuotes).toBe("straight");
    expect(base.typography.doubleQuotes).toBe("curly");

    const withSerial = applyProfilePatch(base, {
      path: ["variants", "punctuation", "serialComma"],
      value: "serial",
    });
    expect(withSerial.variants).toEqual({ punctuation: { serialComma: "serial" } });
    expect(JSON.stringify(withSerial)).toContain('"serialComma":"serial"');

    const reset = applyProfilePatch(withSerial, {
      path: ["variants", "punctuation", "serialComma"],
      value: "unspecified",
    });
    expect(Object.prototype.hasOwnProperty.call(reset, "variants")).toBe(false);
    expect(JSON.stringify(reset)).not.toContain('"variants"');
  });

  it("writes language fields, rejects unsupported paths, and parses as a profile", () => {
    const base = createEmptyProfile("Patch test");
    const patched = applyProfilePatch(base, {
      path: ["language", "numbers", "rangeStyle"],
      value: "to",
    });
    expect(patched.language.numbers.rangeStyle).toBe("to");
    expect(StyleProfileSchema.parse(patched).language.numbers.rangeStyle).toBe("to");
    expect(() => applyProfilePatch(base, { path: ["unknown", "field"], value: 1 })).toThrow(
      /Unsupported profile patch path/,
    );
  });

  it("applies through updateDraft with a revision entry and is idempotent on repeat", () => {
    window.localStorage.clear();
    const base = createEmptyProfile("Adoption test");
    const record = createProfileRecord("Adoption test", "2026-01-01T00:00:00.000Z", base);
    setActiveProfile(record.id);
    const patch = {
      path: ["variants", "punctuation", "serialComma"],
      value: "serial",
    } as const;

    const first = applyProfileAdoptionPatch(patch, "2026-01-01T00:01:00.000Z");
    expect(first.draft?.revision).toBe(2);
    expect(first.revisions).toHaveLength(2);
    expect(first.revisions[1]?.action).toBe("draft-updated");
    expect(first.draft?.variants).toEqual({ punctuation: { serialComma: "serial" } });

    const loaded = loadProfileRecord(record.id);
    expect(loaded?.draft?.revision).toBe(2);
    const beforeRepeat = JSON.stringify(loadState());
    const second = applyProfileAdoptionPatch(patch, "2026-01-01T00:02:00.000Z");
    expect(second.draft?.revision).toBe(2);
    expect(second.revisions).toHaveLength(2);
    expect(JSON.stringify(loadState())).toBe(beforeRepeat);
  });
});

describe("profile adoption with an active published profile", () => {
  let originalOffice: unknown;

  beforeEach(() => {
    originalOffice = (globalThis as { Office?: unknown }).Office;
    (globalThis as { Office?: unknown }).Office = undefined;
    window.localStorage.clear();
  });

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
    window.localStorage.clear();
  });

  it("adopts into the effective profile and adds the choice to an existing unpublished draft", () => {
    const created = createProfileRecord(
      "Adoption test",
      "2026-01-01T00:00:00.000Z",
      createEmptyProfile("Adoption test"),
    );
    setActiveProfile(created.id);
    const published = publishDraft(created, "2026-01-01T00:01:00.000Z").record;
    const active = effectiveProfile(published);
    expect(active).not.toBeNull();
    const edited = applyProfilePatch(active!, {
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
    const withDraft = updateDraft(published, edited, "2026-01-01T00:02:00.000Z").record;
    saveProfileRecord(withDraft);
    const originalDraft = withDraft.draft;
    expect(originalDraft?.revision).toBe(2);

    const updated = applyProfileAdoptionPatch(
      { path: ["variants", "punctuation", "serialComma"], value: "nonSerial" },
      "2026-01-01T00:03:00.000Z",
    );

    const effective = effectiveProfile(updated);
    expect(effective?.variants).toEqual({ punctuation: { serialComma: "nonSerial" } });
    expect(effective?.revision).toBe(3);
    expect(updated.activePublishedRevision).toBe(3);
    expect(effective?.typography.doubleQuotes).toBe(active!.typography.doubleQuotes);
    // Using the waiting edits later must not undo what was chosen on the finding.
    expect(updated.draft?.variants).toEqual({ punctuation: { serialComma: "nonSerial" } });
    expect(updated.draft?.typography.doubleQuotes).toBe("straight");
    expect(updated.revisions.at(-3)).toMatchObject({ action: "draft-updated", revision: 3 });
    expect(updated.revisions.at(-2)).toMatchObject({ action: "published", revision: 3 });
    expect(updated.revisions.at(-1)).toMatchObject({ action: "draft-updated", revision: 4 });

    const selected = selectActiveProfile(loadState());
    expect(selected?.variants).toEqual({ punctuation: { serialComma: "nonSerial" } });

    const serialText =
      "We need apples, pears, and bananas. We bought apples, pears, and bananas. We want plums, figs and dates.";
    const ruleContext = makeRuleContext({
      nodes: [makeNode(serialText, 0)],
      profile: selected!,
    });
    const tally = collectVariantTally(ruleContext, VARIANT_SCANNERS);
    const groups = summariseGroups(tally, VARIANT_ADAPTERS, ruleContext.policy);
    const group = groupFor(groups, "typography:serial-comma");
    expect(group.profileExpectation).toEqual({ mode: "single", formId: "nonSerial" });
    expect(group.status).toBe("profile_conflict");
  });
});

describe("profile adoption straight after publishing", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  it("keeps the adopted convention in the draft the editor loads", () => {
    const created = createProfileRecord(
      "Adoption test",
      "2026-01-01T00:00:00.000Z",
      createEmptyProfile("Adoption test"),
    );
    setActiveProfile(created.id);
    saveProfileRecord(publishDraft(created, "2026-01-01T00:01:00.000Z").record);

    const updated = applyProfileAdoptionPatch(
      { path: ["variants", "punctuation", "serialComma"], value: "nonSerial" },
      "2026-01-01T00:02:00.000Z",
    );

    expect(updated.draft?.revision).toBe(updated.activePublishedRevision);
    expect(updated.draft?.variants).toEqual({ punctuation: { serialComma: "nonSerial" } });
  });
});

describe("profile adoption setup", () => {
  let originalOffice: unknown;

  beforeEach(() => {
    originalOffice = (globalThis as { Office?: unknown }).Office;
    (globalThis as { Office?: unknown }).Office = undefined;
    window.localStorage.clear();
  });

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
    window.localStorage.clear();
  });

  it("throws when there is no active profile", () => {
    saveState({
      ...loadState(),
      profileRecords: {},
      activeProfileId: null,
    });
    expect(() =>
      applyProfileAdoptionPatch(
        { path: ["typography", "doubleQuotes"], value: "straight" },
        "2026-01-01T00:00:00.000Z",
      ),
    ).toThrow(/no active profile/i);
  });
});
