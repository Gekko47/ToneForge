import { describe, expect, it, vi } from "vitest";
import {
  collectVariantTally,
  summariseGroups,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
  NUMBER_DATE_ADAPTER,
  TYPOGRAPHY_ADAPTER,
  UNIT_VARIANTS_ADAPTER,
  type VariantFamilyAdapter,
  type VariantGroupSummary,
} from "../../../../src/rules/variants";
import {
  buildResolution,
  mergeResolutionFindings,
} from "../../../../src/rules/variants/resolutions";
import { planDeterministicChange } from "../../../../src/changes/deterministicChanges";
import {
  DeterministicReviewReportSchema,
  DeterministicReviewSummarySchema,
} from "../../../../src/analysis/deterministic/contracts";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import type { StyleProfileVariants } from "../../../../src/core/domain/StyleProfileVariants";
import type { Finding } from "../../../../src/core/domain/Finding";
import { makeNode, makeRuleContext } from "./fixtures";

const mocks = vi.hoisted(() => ({ applyReviewedPlan: vi.fn() }));
vi.mock("../../../../src/reformat/orchestrator", () => ({
  applyReviewedPlan: mocks.applyReviewedPlan,
}));
import { applyStyleResolution } from "../../../../src/reformat/styleResolutionApply";

function profileWith(typography?: Record<string, unknown>, variants?: StyleProfileVariants) {
  const base = createEmptyProfile("Resolution test");
  return StyleProfileSchema.parse({
    ...base,
    ...(typography === undefined ? {} : { typography: { ...base.typography, ...typography } }),
    ...(variants === undefined ? {} : { variants }),
  });
}

function fixture(text: string, profile = createEmptyProfile("Resolution test")) {
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  const tally = collectVariantTally(ruleContext, VARIANT_SCANNERS);
  const groups = summariseGroups(tally, VARIANT_ADAPTERS, ruleContext.policy);
  return { groups, occurrences: tally.occurrences, tally };
}

function groupFor(groups: readonly VariantGroupSummary[], groupKey: string): VariantGroupSummary {
  const group = groups.find((entry) => entry.groupKey === groupKey);
  if (group === undefined) throw new Error(`missing group ${groupKey}`);
  return group;
}

describe("buildResolution", () => {
  it("builds exact unit changes for follow_document and reports unavailable options", () => {
    const { groups, occurrences } = fixture("The route is 5 km, 6 km and 7 kilometres.");
    const summary = groupFor(groups, "units:kilometre");
    expect(summary.forms.map((form) => [form.formId, form.count])).toEqual([
      ["symbol", 2],
      ["named", 1],
    ]);
    const resolution = buildResolution(summary, "follow_document", occurrences);
    expect(resolution.manual).toEqual([]);
    expect(resolution.findings).toHaveLength(1);
    expect(resolution.findings[0]).toMatchObject({
      category: "language.variant.units",
      ruleId: "language/variantUnits",
      actual: "7 kilometres",
      expected: "7 km",
      deterministic: {
        groupKey: "units:kilometre",
        classification: "internal_inconsistency",
        correctionAvailable: true,
      },
    });
    expect(resolution.findings[0]?.deterministic?.safeBatchKey).toBeUndefined();

    const profileUnavailable = buildResolution(summary, "follow_profile", occurrences);
    expect(profileUnavailable.findings).toEqual([]);
    expect(profileUnavailable.manual).toEqual([]);
    const update = summary.resolutions.find((option) => option.id === "update_profile");
    expect(update).toMatchObject({
      available: false,
      unavailableReason: "The profile cannot express this preference yet",
    });
    expect(buildResolution(summary, "update_profile", occurrences).profilePatch).toBeUndefined();
  });

  it("builds exact number changes whose planned result scans as one form", () => {
    const text = "The figures are 1,000 and 2,000 and 3000.";
    const { groups, occurrences } = fixture(text);
    const summary = groupFor(groups, "numbers:separator-thousands");
    const resolution = buildResolution(summary, "follow_document", occurrences);
    expect(resolution.manual).toEqual([]);
    expect(resolution.findings).toHaveLength(1);
    expect(resolution.findings[0]?.expected).toBe("3,000");
    expect(resolution.findings[0]?.category).toBe("language.variant.numbers");

    const finding = resolution.findings[0] as Finding;
    const changes = planDeterministicChange(finding);
    expect(changes).toHaveLength(1);
    expect(changes[0]?.type).toBe("replaceText");
    const change = changes[0]!;
    const payload = change.payload as { text?: string };
    expect(payload.text).toBe("3,000");
    const nextText =
      text.slice(0, change.range.start) + (payload.text ?? "") + text.slice(change.range.end);
    const forms = new Set<string>();
    NUMBER_DATE_ADAPTER.scanner.scan(nextText, (groupKey, formId) => {
      if (groupKey === "numbers:separator-thousands") forms.add(formId);
    });
    expect([...forms]).toEqual(["comma"]);
  });

  it("builds follow_profile changes for the single profile form and marks them policy violations", () => {
    const profile = profileWith({ doubleQuotes: "straight" });
    const { groups, occurrences } = fixture('He said "a" and "b" and \u201cno\u201d.', profile);
    const summary = groupFor(groups, "typography:double-quotes");
    expect(summary.profileExpectation).toEqual({ mode: "single", formId: "straight" });
    const resolution = buildResolution(summary, "follow_profile", occurrences);
    expect(resolution.manual).toEqual([]);
    expect(resolution.findings).toHaveLength(2);
    expect(resolution.findings.every((finding) => finding.expected === '"')).toBe(true);
    expect(
      resolution.findings.every(
        (finding) => finding.deterministic?.classification === "policy_violation",
      ),
    ).toBe(true);
  });

  it("lists manual edits with reasons for outer quotes and serial comma", () => {
    const outer = fixture('He said "one" and "two" and \u2018three\u2019.');
    const outerSummary = groupFor(outer.groups, "typography:outer-quotes");
    const outerResolution = buildResolution(outerSummary, "adopt_form:double", outer.occurrences);
    expect(outerResolution.findings).toEqual([]);
    expect(outerResolution.manual).toHaveLength(1);
    expect(outerResolution.manual[0]?.reason).toMatch(/nesting/i);
    expect(outerResolution.manual[0]?.location.nodeId).toBeTruthy();

    const serial = fixture(
      "We need apples, pears and bananas. We bought apples, pears, and bananas. We want plums, figs and dates.",
      profileWith(undefined, { punctuation: { serialComma: "serial" } }),
    );
    const serialSummary = groupFor(serial.groups, "typography:serial-comma");
    const serialResolution = buildResolution(serialSummary, "follow_profile", serial.occurrences);
    expect(serialResolution.findings).toEqual([]);
    expect(serialResolution.manual.length).toBeGreaterThan(0);
    expect(serialResolution.manual[0]?.reason).toMatch(/not applied automatically/i);
  });

  it("returns only the profile patch for update_profile when the adapter can express the form", () => {
    const { groups, occurrences } = fixture('He said "a" and "b" and \u201cno\u201d.');
    const summary = groupFor(groups, "typography:double-quotes");
    const withUpdate = {
      ...summary,
      resolutions: summary.resolutions.map((option) =>
        option.id === "update_profile" ? { ...option, available: true } : option,
      ),
    };
    const adapter: VariantFamilyAdapter = {
      ...TYPOGRAPHY_ADAPTER,
      profilePatch: (formId) =>
        formId === "straight" ? { path: ["typography", "doubleQuotes"], value: "straight" } : null,
    };
    const resolution = buildResolution(withUpdate, "update_profile", occurrences, {
      adapters: [adapter, UNIT_VARIANTS_ADAPTER, NUMBER_DATE_ADAPTER],
    });
    expect(resolution.findings).toEqual([]);
    expect(resolution.manual).toEqual([]);
    expect(resolution.profilePatch).toEqual({
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
  });

  it("adds safeBatchKey for an exact-render low-risk group and never for a manual render", () => {
    const { groups, occurrences } = fixture('He said "a" and "b" and \u201cno\u201d.');
    const summary = groupFor(groups, "typography:double-quotes");
    const exact = buildResolution(summary, "follow_profile", occurrences, {
      adapters: [TYPOGRAPHY_ADAPTER, UNIT_VARIANTS_ADAPTER, NUMBER_DATE_ADAPTER],
    });
    expect(exact.findings.length).toBeGreaterThan(0);
    expect(
      exact.findings.every(
        (finding) =>
          finding.deterministic?.safeBatchKey === "variant:typography:double-quotes:curly",
      ),
    ).toBe(true);
    const manualAdapter: VariantFamilyAdapter = {
      ...TYPOGRAPHY_ADAPTER,
      exactRender: false,
      exactRenderForGroup: () => false,
    };
    const manual = buildResolution(summary, "follow_profile", occurrences, {
      adapters: [manualAdapter, UNIT_VARIANTS_ADAPTER, NUMBER_DATE_ADAPTER],
    });
    expect(manual.findings.length).toBeGreaterThan(0);
    expect(
      manual.findings.every((finding) => finding.deterministic?.safeBatchKey === undefined),
    ).toBe(true);
  });

  it("keeps one finding per range when merging with an existing policy finding", () => {
    const { groups, occurrences } = fixture("The figures are 1,000 and 2,000 and 3000.");
    const summary = groupFor(groups, "numbers:separator-thousands");
    const resolution = buildResolution(summary, "follow_document", occurrences);
    const resolutionFinding = resolution.findings[0]!;
    const existing: Finding = {
      ...resolutionFinding,
      id: "11111111-1111-4111-8111-111111111111",
      message: "existing policy finding",
    };
    const other: Finding = {
      ...resolutionFinding,
      id: "22222222-2222-4222-8222-222222222222",
      range: { start: 0, end: 1, unit: "character" },
    };
    const merged = mergeResolutionFindings([existing, other], resolution.findings);
    expect(merged).toHaveLength(2);
    expect(merged.some((finding) => finding.message === "existing policy finding")).toBe(false);
    expect(
      merged.filter(
        (finding) =>
          finding.range.start === resolutionFinding.range.start &&
          finding.range.end === resolutionFinding.range.end,
      ),
    ).toHaveLength(1);
  });

  it("builds 5,000 occurrences within the performance budget", () => {
    const occurrences = Array.from({ length: 5000 }, (_, index) => ({
      nodeId: "n1",
      nodeStart: index * 2,
      nodeEnd: index * 2 + 1,
      documentStart: index * 2,
      documentEnd: index * 2 + 1,
      text: index < 3000 ? "a" : "b",
      formId: index < 3000 ? "a" : "b",
      groupKey: "g",
      family: "typography" as const,
    }));
    const summary: VariantGroupSummary = {
      groupKey: "g",
      family: "typography",
      label: "Synthetic",
      forms: [
        { formId: "a", label: "A", count: 3000, share: 0.6, example: "a" },
        { formId: "b", label: "B", count: 2000, share: 0.4, example: "b" },
      ],
      dominant: "a",
      otherCount: 0,
      profileExpectation: { mode: "silent" },
      status: "mixed",
      nonExemptCount: 5000,
      exemptCount: 0,
      resolutions: [
        {
          id: "follow_profile",
          label: "Match",
          changeCount: 0,
          manualCount: 0,
          available: false,
          unavailableReason: "No profile form",
        },
        {
          id: "follow_document",
          label: "Change 2,000 occurrences to match the document",
          changeCount: 2000,
          manualCount: 0,
          available: true,
        },
        {
          id: "update_profile",
          label: "Update profile",
          changeCount: 0,
          manualCount: 0,
          available: false,
          unavailableReason: "x",
        },
      ],
      safeOneClick: false,
    };
    const adapter: VariantFamilyAdapter = {
      ...TYPOGRAPHY_ADAPTER,
      exactRender: true,
      render: () => ({ text: "a", exact: true }),
    };
    const started = performance.now();
    const resolution = buildResolution(summary, "follow_document", occurrences, {
      adapters: [adapter],
    });
    const elapsed = performance.now() - started;
    expect(resolution.findings).toHaveLength(2000);
    expect(elapsed).toBeLessThan(200);
  });
});

describe("applyStyleResolution crossing", () => {
  const documentIdentity = {
    documentId: "doc-1",
    documentVersion: "v1",
    contentHash: "hash-1",
    structuralHash: "struct-1",
  };

  function reportFor(text: string) {
    const { groups, occurrences } = fixture(text);
    return DeterministicReviewReportSchema.parse({
      reviewType: "deterministic",
      documentIdentity,
      profileId: "00000000-0000-4000-8000-000000000001",
      profileRevision: 1,
      variantGroups: groups,
      variantOccurrences: occurrences,
      coverage: { coverageFingerprint: "fp-1", complete: true },
      summary: DeterministicReviewSummarySchema.parse({}),
    });
  }

  it("plans and applies through reviewed-apply once and reports the changed count", async () => {
    mocks.applyReviewedPlan.mockReset();
    mocks.applyReviewedPlan.mockResolvedValue({
      applied: true,
      verified: true,
      results: [{ changeId: "change-1", applied: true }],
    });
    const report = reportFor("The figures are 1,000 and 2,000 and 3000.");
    const outcome = await applyStyleResolution({
      report,
      groupKey: "numbers:separator-thousands",
      optionId: "follow_document",
    });
    expect(mocks.applyReviewedPlan).toHaveBeenCalledTimes(1);
    const options = mocks.applyReviewedPlan.mock.calls[0]?.[0] as {
      plan: { changes: unknown[] };
      skipRemainingFindingsRefresh: boolean;
    };
    expect(options.plan.changes).toHaveLength(1);
    expect(options.skipRemainingFindingsRefresh).toBe(true);
    expect(outcome).toMatchObject({ verified: true, changedCount: 1, refusal: null });
  });

  it("surfaces a reviewed-apply refusal without claiming a change", async () => {
    mocks.applyReviewedPlan.mockReset();
    mocks.applyReviewedPlan.mockResolvedValue({
      applied: false,
      verified: false,
      verificationError: "Tracked editing is disabled. Enable it in Settings before applying.",
      results: [{ changeId: "change-1", applied: false, error: "Tracked editing is disabled." }],
    });
    const report = reportFor("The figures are 1,000 and 2,000 and 3000.");
    const outcome = await applyStyleResolution({
      report,
      groupKey: "numbers:separator-thousands",
      optionId: "follow_document",
    });
    expect(outcome.verified).toBe(false);
    expect(outcome.applied).toBe(false);
    expect(outcome.refusal).toMatch(/Tracked editing is disabled/);
  });
});
