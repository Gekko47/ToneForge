import { describe, expect, it } from "vitest";
import type { VariantFamilyAdapter } from "../../../../src/rules/variants/adapter";
import {
  summariseGroups,
  VariantGroupSummarySchema,
  type VariantGroupSummary,
} from "../../../../src/rules/variants/groupSummary";
import { collectVariantTally } from "../../../../src/rules/variants/tally";
import type { VariantFamily, VariantScanner } from "../../../../src/rules/variants/types";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { literalScanner, makeFinding, makeNode, makeRuleContext } from "./fixtures";

const PROFILE = createEmptyProfile("Summary test");

const PAIR_SCANNER = literalScanner("spelling", "spelling:organization", [
  ["organization", "organization"],
  ["organisation", "organisation"],
]);

function adapter(overrides: Partial<VariantFamilyAdapter> = {}): VariantFamilyAdapter {
  return {
    family: "spelling",
    scanner: PAIR_SCANNER,
    exactRender: true,
    profileExpectation: () => ({ mode: "silent" }),
    render: (occurrence, targetFormId) => {
      if (targetFormId === "organization" && occurrence.text === "organisation") {
        return { text: "organization", exact: true };
      }
      if (targetFormId === "organisation" && occurrence.text === "organization") {
        return { text: "organisation", exact: true };
      }
      return { manual: "cannot render" };
    },
    formLabel: (formId) =>
      formId === "organization"
        ? "US spelling"
        : formId === "organisation"
          ? "UK spelling"
          : formId,
    groupLabel: () => "Spelling: -ise / -ize",
    ...overrides,
  };
}

function summaryFor(
  text: string,
  adapters: readonly VariantFamilyAdapter[],
  findings: ReturnType<typeof makeFinding>[] = [],
  scanners: readonly VariantScanner[] = [PAIR_SCANNER],
): VariantGroupSummary[] {
  const node = makeNode(text, 0);
  const ruleContext = makeRuleContext({ nodes: [node], profile: PROFILE });
  const tally = collectVariantTally(ruleContext, scanners);
  return summariseGroups(tally, adapters, ruleContext.policy, findings);
}

describe("summariseGroups", () => {
  it("sorts forms by count then first appearance and computes shares", () => {
    const summaries = summaryFor("organization organisation organisation", [adapter()]);
    expect(summaries).toHaveLength(1);
    const summary = summaries[0]!;
    expect(summary.forms).toEqual([
      {
        formId: "organisation",
        label: "UK spelling",
        count: 2,
        share: 2 / 3,
        example: "organisation",
      },
      {
        formId: "organization",
        label: "US spelling",
        count: 1,
        share: 1 / 3,
        example: "organization",
      },
    ]);
    expect(summary.dominant).toBe("organisation");
    expect(summary.status).toBe("mixed");
    expect(summary.nonExemptCount).toBe(3);
    expect(summary.otherCount).toBe(0);
    expect(summary.label).toBe("Spelling: -ise / -ize");
    expect(summary.profileExpectation).toEqual({ mode: "silent" });
    expect(VariantGroupSummarySchema.parse(summary)).toEqual(summary);
  });

  it("caps displayed forms at four and counts the remainder in otherCount", () => {
    const scanner: VariantScanner = {
      family: "typography",
      scan(_text, emit) {
        ["a", "a", "b", "c", "d", "e"].forEach((token, index) => {
          emit("typography:forms", token, index * 2, index * 2 + 1);
        });
      },
    };
    const text = "a a b c d e";
    const node = makeNode(text, 0);
    const ruleContext = makeRuleContext({ nodes: [node], profile: PROFILE });
    const tally = collectVariantTally(ruleContext, [scanner]);
    const familyAdapter: VariantFamilyAdapter = {
      family: "typography",
      scanner,
      exactRender: true,
      profileExpectation: () => ({ mode: "silent" }),
      render: (occurrence) => ({ text: occurrence.text, exact: true }),
    };
    const summary = summariseGroups(tally, [familyAdapter], ruleContext.policy)[0]!;
    expect(summary.forms).toHaveLength(4);
    expect(summary.forms.map((form) => [form.formId, form.count])).toEqual([
      ["a", 2],
      ["b", 1],
      ["c", 1],
      ["d", 1],
    ]);
    expect(summary.nonExemptCount).toBe(6);
    expect(summary.otherCount).toBe(1);
  });

  it("offers count-bearing profile and document resolutions", () => {
    const summary = summaryFor("organization organisation organisation", [
      adapter({ profileExpectation: () => ({ mode: "single", formId: "organization" }) }),
    ])[0]!;
    expect(summary.status).toBe("profile_conflict");
    const followProfile = summary.resolutions.find((option) => option.id === "follow_profile");
    expect(followProfile).toMatchObject({
      available: true,
      changeCount: 2,
      manualCount: 0,
    });
    const followDocument = summary.resolutions.find((option) => option.id === "follow_document");
    expect(followDocument).toMatchObject({ available: true, changeCount: 1, manualCount: 0 });
    const updateProfile = summary.resolutions.find((option) => option.id === "update_profile");
    expect(updateProfile).toMatchObject({
      available: false,
      unavailableReason: "The profile cannot express this preference yet",
    });
  });

  it("counts manual renders separately and marks a target unavailable when already satisfied", () => {
    const summary = summaryFor("organization organisation", [
      adapter({
        exactRender: false,
        profileExpectation: () => ({ mode: "single", formId: "organization" }),
        render: () => ({ manual: "needs a human" }),
      }),
    ])[0]!;
    const followProfile = summary.resolutions.find((option) => option.id === "follow_profile");
    expect(followProfile).toMatchObject({ available: true, changeCount: 0, manualCount: 1 });

    const already = summaryFor("organization", [
      adapter({ profileExpectation: () => ({ mode: "single", formId: "organization" }) }),
    ])[0]!;
    expect(already.resolutions.find((option) => option.id === "follow_profile")).toMatchObject({
      available: false,
      unavailableReason: "The document already matches your profile",
    });
  });

  it("offers explicit adopt_form choices for ties and one_of expectations", () => {
    const tie = summaryFor("organization organisation", [adapter()])[0]!;
    expect(tie.status).toBe("no_dominant");
    expect(tie.resolutions.map((option) => option.id)).toEqual([
      "follow_profile",
      "follow_document",
      "adopt_form:organization",
      "adopt_form:organisation",
      "update_profile",
    ]);
    expect(tie.resolutions.find((option) => option.id === "follow_document")).toMatchObject({
      available: false,
      unavailableReason: "The document does not favour one form",
    });
    expect(tie.resolutions.find((option) => option.id === "adopt_form:organization")).toMatchObject(
      {
        available: true,
        changeCount: 1,
        manualCount: 0,
      },
    );

    const oneOf = summaryFor("organization organization organisation", [
      adapter({
        profileExpectation: () => ({ mode: "one_of", formIds: ["organization", "organisation"] }),
      }),
    ])[0]!;
    expect(oneOf.status).toBe("mixed");
    expect(oneOf.resolutions.some((option) => option.id === "adopt_form:organisation")).toBe(true);
  });

  it("offers the rarer form too when no house rule settles it", () => {
    const text = "organisation organisation organization";
    const adopts = (group: VariantGroupSummary) =>
      group.resolutions.filter(({ id }) => id.startsWith("adopt_form:")).map(({ id }) => id);
    expect(adopts(summaryFor(text, [adapter()])[0]!)).toContain("adopt_form:organization");
    const ruled = adapter({
      profileExpectation: () => ({ mode: "single", formId: "organisation" }),
    });
    expect(adopts(summaryFor(text, [ruled])[0]!)).toEqual([]);
  });

  it("makes update_profile available only when the adapter can patch the dominant form", () => {
    const withPatch = summaryFor("organization organization organisation", [
      adapter({
        profilePatch: (formId) =>
          formId === "organization"
            ? { path: ["variants", "spelling", "preferred"], value: "a" }
            : null,
      }),
    ])[0]!;
    expect(withPatch.resolutions.find((option) => option.id === "update_profile")).toMatchObject({
      available: true,
    });
  });

  it("sets safeOneClick only for an exact low-risk single-expectation mixed group", () => {
    const mixedText = "organization organization organisation";
    const node = makeNode(mixedText, 0);
    const ruleContext = makeRuleContext({ nodes: [node], profile: PROFILE });
    const tally = collectVariantTally(ruleContext, [PAIR_SCANNER]);
    const groupKey = tally.groups[0]!.groupKey;
    const single = adapter({
      profileExpectation: () => ({ mode: "single", formId: "organization" }),
    });
    const findings = [
      makeFinding("11111111-1111-4111-8111-111111111111", groupKey, { safeBatchKey: "safe" }),
    ];
    const safe = summariseGroups(tally, [single], ruleContext.policy, findings)[0]!;
    expect(safe.status).toBe("mixed");
    expect(safe.safeOneClick).toBe(true);

    const profileOwned = summariseGroups(tally, [single], ruleContext.policy, [])[0]!;
    expect(profileOwned.safeOneClick).toBe(true);
    const silent = summariseGroups(tally, [adapter()], ruleContext.policy, findings)[0]!;
    expect(silent.safeOneClick).toBe(false);
    const unsafeFinding = summariseGroups(tally, [single], ruleContext.policy, [
      makeFinding("22222222-2222-4222-8222-222222222222", groupKey),
    ])[0]!;
    expect(unsafeFinding.safeOneClick).toBe(false);
    const possible = summariseGroups(tally, [single], ruleContext.policy, [
      makeFinding("33333333-3333-4333-8333-333333333333", groupKey, {
        safeBatchKey: "safe",
        classification: "possible_inconsistency",
      }),
    ])[0]!;
    expect(possible.safeOneClick).toBe(false);
    const notExact = summariseGroups(
      tally,
      [adapter({ ...single, exactRender: false })],
      ruleContext.policy,
      findings,
    )[0]!;
    expect(notExact.safeOneClick).toBe(false);
  });

  it("never marks a non-low-risk family as safeOneClick", () => {
    const text = "km km";
    const scanner: VariantScanner = literalScanner("units", "units:kilometre", [["km", "km"]]);
    const familyAdapter: VariantFamilyAdapter = {
      family: "units",
      scanner,
      exactRender: true,
      profileExpectation: () => ({ mode: "silent" }),
      render: () => ({ text: "kilometre", exact: true }),
    };
    const node = makeNode(text, 0);
    const ruleContext = makeRuleContext({ nodes: [node], profile: PROFILE });
    const tally = collectVariantTally(ruleContext, [scanner]);
    const summary = summariseGroups(tally, [familyAdapter], ruleContext.policy, [
      makeFinding("44444444-4444-4444-8444-444444444444", tally.groups[0]!.groupKey, {
        safeBatchKey: "safe",
      }),
    ])[0]!;
    expect(summary.family).toBe("units" as VariantFamily);
    expect(summary.safeOneClick).toBe(false);
  });
});
