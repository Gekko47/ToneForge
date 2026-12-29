/** A period is not a date, and a figure needs a figure in its own words. */
import { describe, expect, it } from "vitest";
import { hashText } from "../../../../src/shared/utils/text";
import type { ExpertReportClaim } from "../../../../src/analysis/consistency/contracts";
import { retrieveCandidates } from "../../../../src/analysis/consistency/candidates";
import { buildIndices } from "../../../../src/analysis/consistency/indices";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
} from "../../../../src/analysis/consistency/normalisation";
import { claim } from "../../../fixtures/consistencyClaims";

const anchor = (exactText: string) => ({
  documentId: "doc-fixture",
  sectionPath: ["Programme"],
  paragraphId: "p-1",
  startOffset: 0,
  endOffset: exactText.length,
  exactText,
  evidenceHash: hashText(exactText),
});

const run = (claims: ExpertReportClaim[], check: "C2" | "C3") =>
  retrieveCandidates({
    indices: buildIndices(normaliseClaims(claims)),
    aliases: buildAliasIndex(collectAliasEntries(claims)),
    maxPerSubject: 400,
    checks: [check],
  }).candidates.map(({ claimIds }) => [...claimIds]);

const dated = (id: string, words: string, date: string) =>
  claim({
    id,
    predicate: { text: "the loft works" },
    temporal: { eventDate: { raw: date, coarse: false } },
    evidence: anchor(words),
  });

const rooms = (id: string, words: string, value: number) =>
  claim({
    id,
    predicate: { text: "rooms affected" },
    values: [{ raw: String(value), normalized: value, unit: "rooms" }],
    evidence: anchor(words),
  });

describe("C3 leaves a period out", () => {
  const point = dated("d-1", "The loft works were inspected on 9 May.", "9 May 2025");

  it.each([
    "The loft works run from 3 May to completion.",
    "The loft works ran from 3 May 2025 until the handover.",
    "The loft works took place between 3 May and 20 June.",
    "The loft works took place between 3 and 20 May.",
  ])("does not compare %j as a date", (words) => {
    expect(run([dated("s-1", words, "3 May 2025"), point], "C3")).toEqual([]);
  });

  it.each([
    "Handover was on 3 May.",
    "The handover moved from 3 May to 9 May.",
    "Handover, agreed between the parties and the surveyor, was on 3 May.",
    "A letter from the tenant to the landlord is dated 3 May.",
  ])("still compares %j", (words) => {
    expect(run([dated("s-1", words, "3 May 2025"), point], "C3")).toEqual([["s-1", "d-1"]]);
  });
});

describe("C2 needs a figure in the claim's own words", () => {
  const counted = rooms("f-2", "The leak affected 14 rooms.", 14);

  it.each([
    "The leak affected several rooms.",
    "The leak affected the rooms named in “Schedule 12”.",
    'The leak affected the rooms the tenant calls "the twelve".',
    "The leak affected the rooms in the tenant's ‘list of 12’.",
  ])("leaves out %j", (words) => {
    expect(run([rooms("f-1", words, 12), counted], "C2")).toEqual([]);
  });

  it.each([
    "The leak affected twelve rooms.",
    "The leak affected 12 rooms.",
    "The leak affected a dozen rooms.",
    "The leak shut the rooms for a week.",
    "The leak affected none of the rooms.",
    "The landlord's surveyor found the tenant's 12 rooms affected.",
  ])("still compares %j", (words) => {
    expect(run([rooms("f-1", words, 12), counted], "C2")).toEqual([["f-1", "f-2"]]);
  });
});
