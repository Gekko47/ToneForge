/**
 * The joined profile stays inside the half-budget bound (D18, ADR-0194).
 *
 * Joining puts both histories in one record, and each entry now differs from the
 * base in either half, so the worst case is measured rather than assumed:
 * 122,900 bytes at v18.
 */
import { describe, expect, it } from "vitest";
import {
  createRecord,
  newProfileId,
  REVISION_RETENTION_CAP,
  updateDraft,
  type ProfileRecord,
} from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { migrate } from "../../../../src/core/state/migration";
import {
  allSectionsWorstCaseVariants,
  variantRecordWithSaves,
} from "../../../fixtures/variantBudgetFixtures";

const HALF_BUDGET_BYTES = 256 * 1024;

/** A tone whose every dimension with free text is full and changes at each save. */
function busyTone(name: string): ProfileRecord {
  const blank = createEmptyProfile(name, 1, "semantic");
  const at = (index: number) => new Date(Date.UTC(2025, 0, 1, 0, index)).toISOString();
  const voice = (index: number) => ({
    ...blank.semantic,
    tone: { ...blank.semantic.tone, description: `${index} `.padEnd(240, "t") },
    voice: { ...blank.semantic.voice, description: `${index} `.padEnd(240, "v") },
    register: { ...blank.semantic.register, description: `${index} `.padEnd(240, "r") },
  });
  let record = createRecord(newProfileId(), name, at(0), { ...blank, semantic: voice(0) });
  Array.from({ length: REVISION_RETENTION_CAP }, (_unused, index) => index + 1).forEach((index) => {
    record = updateDraft(record, { ...record.draft!, semantic: voice(index) }, at(index)).record;
  });
  return record;
}

describe("joined profile budget", () => {
  it("keeps the all-sections worst case, joined and full of history, under the bound", () => {
    const styles = ["House", "Legal", "Marketing"].map((name) =>
      variantRecordWithSaves(name, REVISION_RETENTION_CAP + 10, allSectionsWorstCaseVariants()),
    );
    const tones = ["Forensic", "Friendly"].map(busyTone);
    const state = migrate({
      version: 17,
      profileRecords: Object.fromEntries(styles.map((record) => [record.id, record])),
      activeProfileId: styles[0]!.id,
      semanticProfileRecords: Object.fromEntries(tones.map((record) => [record.id, record])),
      activeSemanticProfileId: tones[0]!.id,
      governanceProfiles: {},
      governanceHistory: {},
      settings: {},
    });
    const joined = state.profileRecords[styles[0]!.id]!;
    expect(joined.revisions.length).toBeGreaterThan(REVISION_RETENTION_CAP * 2);
    const bytes = new TextEncoder().encode(JSON.stringify(state)).length;
    expect(bytes).toBeLessThan(HALF_BUDGET_BYTES);
  });
});
