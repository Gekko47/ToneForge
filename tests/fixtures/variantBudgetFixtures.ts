/**
 * Shared retention-cap and all-sections worst-case fixtures for the D18
 * persisted-state budget tests (Batch 19+; worst case Batch 32).
 */
import { createEmptyProfile } from "../../src/core/domain/StyleProfile";
import {
  withStyleProfileVariants,
  type StyleProfileVariants,
} from "../../src/core/domain/StyleProfileVariants";
import {
  createRecord,
  newProfileId,
  updateDraft,
  type ProfileRecord,
} from "../../src/core/domain/ProfileRecord";

/** A profile record with `saves` draft updates after its creation revision. */
export function recordWithSaves(name: string, saves: number): ProfileRecord {
  let rec = createRecord(
    newProfileId(),
    name,
    "2026-01-01T00:00:00.000Z",
    createEmptyProfile(name, 1),
  );
  Array.from({ length: saves }, (_unused, index) => index).forEach((index) => {
    const draft = rec.draft;
    if (!draft) throw new Error("expected the record to have a draft");
    rec = updateDraft(
      rec,
      { ...draft, name: `${name} save ${index}` },
      "2026-01-01T00:00:00.000Z",
    ).record;
  });
  return rec;
}

/** A record whose every snapshot carries the given non-default variants. */
export function variantRecordWithSaves(
  name: string,
  saves: number,
  variants: StyleProfileVariants,
): ProfileRecord {
  const profile = withStyleProfileVariants(createEmptyProfile(name, 1), variants);
  let rec = createRecord(newProfileId(), name, "2026-01-01T00:00:00.000Z", profile);
  Array.from({ length: saves }, (_unused, index) => index).forEach((index) => {
    const draft = rec.draft;
    if (!draft) throw new Error("expected the record to have a draft");
    rec = updateDraft(
      rec,
      { ...draft, name: `${name} save ${index}` },
      "2026-01-01T00:00:00.000Z",
    ).record;
  });
  return rec;
}

/**
 * Every landed variants section at a non-default value, with the stage and
 * literal-map spelling budgets at their schema caps (D18).
 */
export function allSectionsWorstCaseVariants(): StyleProfileVariants {
  return {
    units: { internalConsistency: false, systemMix: true },
    numbers: { internalConsistency: false },
    punctuation: { serialComma: "serial" },
    capitalisation: { internalConsistency: false },
    abbreviations: { internalConsistency: false },
    spelling: {
      internalConsistency: false,
      enforceLocale: true,
      exceptions: Array.from(
        { length: 200 },
        (_unused, index) => `exception-${String(index).padStart(3, "0")}`,
      ),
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
    citation: { style: "author-date", internalConsistency: false },
    usage: {
      contractions: "avoid",
      firstPerson: "avoid",
      fragmentsInLists: "avoid",
      passive: "avoid",
    },
  };
}
