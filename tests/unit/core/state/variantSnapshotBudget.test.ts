import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { ruleById } from "../../../../src/analysis/deterministic/ruleRegistry";
import {
  applyProfilePatch,
  pruneStyleProfileVariants,
  resolveVariants,
  writeVariantValue,
  withStyleProfileVariants,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import {
  createRecord,
  newProfileId,
  REVISION_RETENTION_CAP,
  updateDraft,
  type ProfileRecord,
} from "../../../../src/core/domain/ProfileRecord";
import { loadState, saveProfileRecord } from "../../../../src/core/state/persistence";

const NOW = "2026-01-01T00:00:00.000Z";
const ROAMING_SETTINGS_BUDGET_BYTES = 512 * 1024;

function recordWithSaves(name: string, saves: number): ProfileRecord {
  let rec = createRecord(newProfileId(), name, NOW, createEmptyProfile(name, 1));
  Array.from({ length: saves }, (_unused, index) => index).forEach((index) => {
    const draft = rec.draft;
    if (!draft) throw new Error("expected the record to have a draft");
    rec = updateDraft(rec, { ...draft, name: `${name} save ${index}` }, NOW).record;
  });
  return rec;
}

function variantRecordWithSaves(
  name: string,
  saves: number,
  variants: StyleProfileVariants,
): ProfileRecord {
  const profile = withStyleProfileVariants(createEmptyProfile(name, 1), variants);
  let rec = createRecord(newProfileId(), name, NOW, profile);
  Array.from({ length: saves }, (_unused, index) => index).forEach((index) => {
    const draft = rec.draft;
    if (!draft) throw new Error("expected the record to have a draft");
    rec = updateDraft(rec, { ...draft, name: `${name} save ${index}` }, NOW).record;
  });
  return rec;
}

/**
 * D18 budget guard: default variants add zero bytes to a retained snapshot and
 * the three-profile retention-cap payload stays under half the roaming budget.
 * Family batches add their non-default section case here (Batch 20 onward).
 */
describe("variant snapshot budget", () => {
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

  it("serializes no variants key and adds zero bytes per snapshot", () => {
    const profile = createEmptyProfile("Variant default");
    expect(Object.prototype.hasOwnProperty.call(profile, "variants")).toBe(false);
    expect(JSON.stringify(profile)).not.toContain('"variants"');
    expect(JSON.stringify(StyleProfileSchema.parse(profile))).toBe(JSON.stringify(profile));

    const record = recordWithSaves("House", REVISION_RETENTION_CAP);
    record.revisions.forEach((revision) => {
      expect(Object.prototype.hasOwnProperty.call(revision.profile, "variants")).toBe(false);
      expect(JSON.stringify(revision.profile)).not.toContain('"variants"');
    });
    const parsed = record.revisions.map((revision) => StyleProfileSchema.parse(revision.profile));
    expect(parsed.map((item) => JSON.stringify(item))).toEqual(
      record.revisions.map((revision) => JSON.stringify(revision.profile)),
    );
  });

  it("adds no profile field for the formatting peer consistency rule", () => {
    const rule = ruleById("formatting/peerConsistency");
    expect(rule).toBeDefined();
    expect(rule?.requiresProfile).toBe(false);
    expect(rule?.profilePaths).toEqual([]);
    const profile = createEmptyProfile("Formatting peer");
    expect(Object.prototype.hasOwnProperty.call(profile, "variants")).toBe(false);
    expect(JSON.stringify(StyleProfileSchema.parse(profile))).toBe(JSON.stringify(profile));
  });

  it("keeps three profiles at the retention cap under the half-budget bound", () => {
    const records = ["House", "Legal", "Marketing"].map((name) =>
      recordWithSaves(name, REVISION_RETENTION_CAP + 10),
    );
    records.forEach(saveProfileRecord);

    const payload = JSON.stringify(loadState());
    const bytes = new TextEncoder().encode(payload).length;
    expect(payload).not.toContain('"variants"');
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default units section and keeps a non-default systemMix under half budget", () => {
    expect(pruneStyleProfileVariants({ units: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).units).toEqual({
      internalConsistency: true,
      systemMix: false,
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "units", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    const profile = withStyleProfileVariants(createEmptyProfile("Units variant", 1), {
      units: { systemMix: true },
    });
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual({ units: { systemMix: true } });
    expect(JSON.stringify(parsed)).toContain('"systemMix":true');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, {
        units: { systemMix: true },
      }),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"systemMix":true');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default numbers section and keeps a non-default toggle under half budget", () => {
    expect(pruneStyleProfileVariants({ numbers: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).numbers).toEqual({ internalConsistency: true });
    expect(
      writeVariantValue(
        undefined,
        { section: "numbers", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    const profile = withStyleProfileVariants(createEmptyProfile("Numbers variant", 1), {
      numbers: { internalConsistency: false },
    });
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual({ numbers: { internalConsistency: false } });
    expect(JSON.stringify(parsed)).toContain('"internalConsistency":false');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, {
        numbers: { internalConsistency: false },
      }),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"internalConsistency":false');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default punctuation section and keeps a non-default serialComma under half budget", () => {
    expect(pruneStyleProfileVariants({ punctuation: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).punctuation).toEqual({ serialComma: "unspecified" });
    expect(
      writeVariantValue(
        undefined,
        { section: "punctuation", field: "serialComma", defaultValue: "unspecified" },
        "unspecified",
      ),
    ).toBeUndefined();

    const profile = withStyleProfileVariants(createEmptyProfile("Punctuation variant", 1), {
      punctuation: { serialComma: "serial" },
    });
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual({ punctuation: { serialComma: "serial" } });
    expect(JSON.stringify(parsed)).toContain('"serialComma":"serial"');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, {
        punctuation: { serialComma: "serial" },
      }),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"serialComma":"serial"');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default capitalisation section and keeps a non-default toggle under half budget", () => {
    expect(pruneStyleProfileVariants({ capitalisation: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).capitalisation).toEqual({
      internalConsistency: true,
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "capitalisation", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    const profile = withStyleProfileVariants(createEmptyProfile("Capitalisation variant", 1), {
      capitalisation: { internalConsistency: false },
    });
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual({ capitalisation: { internalConsistency: false } });
    expect(JSON.stringify(parsed)).toContain('"internalConsistency":false');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, {
        capitalisation: { internalConsistency: false },
      }),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"internalConsistency":false');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default abbreviations section and keeps a non-default toggle under half budget", () => {
    expect(pruneStyleProfileVariants({ abbreviations: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).abbreviations).toEqual({
      internalConsistency: true,
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "abbreviations", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    const profile = withStyleProfileVariants(createEmptyProfile("Abbreviations variant", 1), {
      abbreviations: { internalConsistency: false },
    });
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual({ abbreviations: { internalConsistency: false } });
    expect(JSON.stringify(parsed)).toContain('"internalConsistency":false');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, {
        abbreviations: { internalConsistency: false },
      }),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"internalConsistency":false');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);
  });

  it("omits a default spelling section and keeps the widest non-default spelling fields under half budget", () => {
    expect(pruneStyleProfileVariants({ spelling: {} })).toBeUndefined();
    expect(
      pruneStyleProfileVariants({ spelling: { exceptions: [], preferred: {} } }),
    ).toBeUndefined();
    expect(resolveVariants({ variants: {} }).spelling).toEqual({
      internalConsistency: true,
      enforceLocale: false,
      exceptions: [],
      preferred: {},
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "spelling", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    // Every spelling field is non-default; the schema-max 200-exception and
    // all-sections D18 worst case is closed in Batch 32 per the plan.
    const widest: StyleProfileVariants = {
      spelling: {
        internalConsistency: false,
        enforceLocale: true,
        exceptions: [
          "colour",
          "colourful",
          "favour",
          "honour",
          "behaviour",
          "centre",
          "theatre",
          "organise",
          "analyse",
          "defence",
          "catalogue",
          "email",
        ],
        preferred: {
          our: "a",
          re: "b",
          ise: "a",
          yse: "b",
          ll: "a",
          ogue: "b",
          ence: "a",
          aeoe: "b",
          compound: "a",
        },
      },
    };
    const profile = withStyleProfileVariants(createEmptyProfile("Spelling variant", 1), widest);
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual(widest);
    expect(JSON.stringify(parsed)).toContain('"enforceLocale":true');
    expect(JSON.stringify(parsed)).toContain('"exceptions":[');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, widest),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"preferred":{"our":"a"');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);

    const patched = applyProfilePatch(createEmptyProfile("Spelling patch", 1), {
      path: ["variants", "spelling", "preferred", "our"],
      value: "a",
    });
    expect(JSON.stringify(patched)).toContain('"preferred":{"our":"a"}');
    const cleared = applyProfilePatch(patched, {
      path: ["variants", "spelling", "preferred", "our"],
      value: undefined,
    });
    expect(Object.prototype.hasOwnProperty.call(cleared, "variants")).toBe(false);
  });

  it("omits a default citation section and keeps a non-default style under half budget", () => {
    expect(pruneStyleProfileVariants({ citation: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).citation).toEqual({
      style: "none",
      internalConsistency: true,
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "citation", field: "style", defaultValue: "none" },
        "none",
      ),
    ).toBeUndefined();
    expect(
      writeVariantValue(
        undefined,
        { section: "citation", field: "internalConsistency", defaultValue: true },
        true,
      ),
    ).toBeUndefined();

    const citation: StyleProfileVariants = {
      citation: { style: "author-date", internalConsistency: false },
    };
    const profile = withStyleProfileVariants(createEmptyProfile("Citation variant", 1), citation);
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual(citation);
    expect(JSON.stringify(parsed)).toContain('"style":"author-date"');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, citation),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"style":"author-date"');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);

    const patched = applyProfilePatch(createEmptyProfile("Citation patch", 1), {
      path: ["variants", "citation", "style"],
      value: "numeric",
    });
    expect(JSON.stringify(patched)).toContain('"style":"numeric"');
    const reset = applyProfilePatch(patched, {
      path: ["variants", "citation", "style"],
      value: "none",
    });
    expect(Object.prototype.hasOwnProperty.call(reset, "variants")).toBe(false);
  });

  it("omits a default usage section and keeps the widest non-default toggle set under half budget", () => {
    expect(pruneStyleProfileVariants({ usage: {} })).toBeUndefined();
    expect(resolveVariants({ variants: {} }).usage).toEqual({
      contractions: "unspecified",
      firstPerson: "unspecified",
      fragmentsInLists: "unspecified",
      passive: "unspecified",
    });
    expect(
      writeVariantValue(
        undefined,
        { section: "usage", field: "contractions", defaultValue: "unspecified" },
        "unspecified",
      ),
    ).toBeUndefined();

    const widest: StyleProfileVariants = {
      usage: {
        contractions: "avoid",
        firstPerson: "avoid",
        fragmentsInLists: "avoid",
        passive: "avoid",
      },
    };
    const profile = withStyleProfileVariants(createEmptyProfile("Usage variant", 1), widest);
    const parsed = StyleProfileSchema.parse(profile);
    expect(parsed.variants).toEqual(widest);
    expect(JSON.stringify(parsed)).toContain('"contractions":"avoid"');
    expect(JSON.stringify(parsed)).toContain('"passive":"avoid"');

    const records = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, widest),
    );
    records.forEach(saveProfileRecord);
    const payload = JSON.stringify(loadState());
    expect(payload).toContain('"fragmentsInLists":"avoid"');
    const bytes = new TextEncoder().encode(payload).length;
    expect(bytes).toBeLessThan(ROAMING_SETTINGS_BUDGET_BYTES / 2);

    const patched = applyProfilePatch(createEmptyProfile("Usage patch", 1), {
      path: ["variants", "usage", "passive"],
      value: "avoid",
    });
    expect(JSON.stringify(patched)).toContain('"passive":"avoid"');
    const reset = applyProfilePatch(patched, {
      path: ["variants", "usage", "passive"],
      value: "unspecified",
    });
    expect(Object.prototype.hasOwnProperty.call(reset, "variants")).toBe(false);
  });

  it("adds no default bytes when an already-patched field is patched again", () => {
    const base = createEmptyProfile("Adoption budget", 1);
    const patch = { path: ["variants", "punctuation", "serialComma"], value: "serial" } as const;
    const patched = applyProfilePatch(base, patch);
    const repeated = applyProfilePatch(patched, patch);
    expect(JSON.stringify(repeated)).toBe(JSON.stringify(patched));
    expect(JSON.stringify(patched)).toContain('"serialComma":"serial"');
    expect(JSON.stringify(patched)).not.toContain('"internalConsistency"');

    const reset = applyProfilePatch(patched, {
      path: ["variants", "punctuation", "serialComma"],
      value: "unspecified",
    });
    expect(Object.prototype.hasOwnProperty.call(reset, "variants")).toBe(false);
    expect(JSON.stringify(reset)).not.toContain('"variants"');
  });
});
