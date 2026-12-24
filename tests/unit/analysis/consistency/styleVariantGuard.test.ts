import { describe, expect, it } from "vitest";
import { retrieveCandidates } from "../../../../src/analysis/consistency/candidates";
import {
  allStyleVariants,
  isStyleVariantOnly,
} from "../../../../src/analysis/consistency/candidates/styleVariantGuard";
import { buildIndices } from "../../../../src/analysis/consistency/indices";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
} from "../../../../src/analysis/consistency/normalisation";
import { claim } from "../../../fixtures/consistencyClaims";

const said = (text: string, raw?: string, extra: Record<string, unknown> = {}) =>
  claim({
    id: `${text}|${raw ?? ""}`,
    subjectIds: ["entity-works"],
    predicate: { text },
    ...(raw === undefined ? {} : { values: [{ raw }] }),
    ...extra,
  });

function checksFor(claims: ReturnType<typeof said>[]) {
  const normalised = normaliseClaims(claims);
  return retrieveCandidates({
    indices: buildIndices(normalised),
    aliases: buildAliasIndex(collectAliasEntries(claims)),
    maxPerSubject: 10,
    checks: ["C1", "C6"],
  }).candidates.map((candidate) => candidate.checkId);
}

describe("style-only variants", () => {
  it.each([
    ["the colour of the works", "the color of the works"],
    ["the organisation's plan was organised", "the organisation's plan was organized"],
    ["the web site was live", "the website was live"],
    ["the Internet link failed", "the internet link failed"],
  ])("treats %s and %s as one usage", (left, right) => {
    expect(isStyleVariantOnly(said(left), said(right))).toBe(true);
    expect(checksFor([said(left), said(right)])).toEqual([]);
  });

  it("treats a unit symbol and its name as one value", () => {
    const claims = [said("the run length", "10 km"), said("the run length", "10 kilometres")];
    expect(allStyleVariants(claims)).toBe(true);
    expect(checksFor(claims)).toEqual([]);
  });

  it("keeps a differing value", () => {
    expect(
      isStyleVariantOnly(said("the run length", "10 km"), said("the run length", "12 km")),
    ).toBe(false);
  });

  it("keeps real terminology drift", () => {
    const claims = [said("the variation was issued"), said("the change order was issued")];
    expect(isStyleVariantOnly(claims[0]!, claims[1]!)).toBe(false);
    expect(checksFor(claims)).toContain("C1");
  });

  it("does not fold case, plurals or polarity outside the closed map", () => {
    expect(isStyleVariantOnly(said("the Works ended"), said("the works ended"))).toBe(false);
    expect(isStyleVariantOnly(said("a delay"), said("a delays"))).toBe(false);
    expect(
      isStyleVariantOnly(said("it rained"), said("it rained", undefined, { polarity: "negative" })),
    ).toBe(false);
  });

  it("is not a variant group when a claim is missing", () => {
    expect(allStyleVariants([undefined])).toBe(false);
    expect(allStyleVariants([said("x"), undefined])).toBe(false);
  });
});
