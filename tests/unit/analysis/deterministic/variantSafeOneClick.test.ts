import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { buildVariantReport } from "../../../../src/analysis/deterministic/variantReport";
import { buildResolution, TYPOGRAPHY_ADAPTER } from "../../../../src/rules/variants";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../../src/core/domain/StyleProfile";
import type { StyleProfileVariants } from "../../../../src/core/domain/StyleProfileVariants";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

function profileWith(
  options: { typography?: Record<string, unknown>; variants?: StyleProfileVariants } = {},
): StyleProfile {
  const base = createEmptyProfile("Safe one click");
  return StyleProfileSchema.parse({
    ...base,
    ...(options.typography === undefined
      ? {}
      : { typography: { ...base.typography, ...options.typography } }),
    ...(options.variants === undefined ? {} : { variants: options.variants }),
  });
}

async function reportFor(text: string, profile: StyleProfile = profileWith()) {
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  const report = await runDeterministicReview({ context: ruleContext.context });
  return { report, ruleContext };
}

describe("safe one-click reachability from real reports", () => {
  it("marks an exact low-risk single-expectation mixed typography group safe", async () => {
    const profile = profileWith({ typography: { doubleQuotes: "straight" } });
    const ruleContext = makeRuleContext({
      nodes: [makeNode('He said "yes" and "more" and \u201cno\u201d.', 0)],
      profile,
    });
    const report = await runDeterministicReview({ context: ruleContext.context });
    expect(
      report.variantGroups.find((entry) => entry.groupKey === "typography:double-quotes"),
    ).toMatchObject({
      status: "mixed",
      profileExpectation: { mode: "single", formId: "straight" },
      safeOneClick: true,
    });
    const variantReport = buildVariantReport(ruleContext, []);
    expect(
      variantReport.variantGroups.find((entry) => entry.groupKey === "typography:double-quotes")
        ?.safeOneClick,
    ).toBe(true);
  });

  it("marks an exact low-risk single-expectation mixed spelling group safe and tags its findings", async () => {
    const profile = profileWith({ variants: { spelling: { preferred: { ise: "b" } } } });
    const { report } = await reportFor("organize and organize and organise.", profile);
    expect(
      report.variantGroups.find((entry) => entry.groupKey === "spelling:ise:organ"),
    ).toMatchObject({
      status: "mixed",
      profileExpectation: { mode: "single", formId: "b" },
      safeOneClick: true,
    });
    const findings = report.findings.filter(
      (finding) => finding.ruleId === "language/variantSpelling",
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(
      findings.every(
        (finding) => finding.deterministic?.safeBatchKey === "variant:spelling:ise:organ:b",
      ),
    ).toBe(true);
  });

  it("never marks a manual-render single-expectation mixed group safe", async () => {
    const profile = profileWith({ variants: { punctuation: { serialComma: "serial" } } });
    const text =
      "We like red, green, and blue. We prefer red, green, and blue. We need red, green and blue.";
    const { report } = await reportFor(text, profile);
    const group = report.variantGroups.find(
      (entry) => entry.groupKey === "typography:serial-comma",
    );
    expect(group).toMatchObject({
      status: "mixed",
      profileExpectation: { mode: "single", formId: "serial" },
      safeOneClick: false,
    });
    const findings = report.findings.filter(
      (finding) => finding.ruleId === "language/variantSerialComma",
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((finding) => finding.deterministic?.safeBatchKey === undefined)).toBe(
      true,
    );
    const resolution = buildResolution(group!, "follow_profile", report.variantOccurrences);
    expect(resolution.findings).toEqual([]);
    expect(resolution.manual.length).toBeGreaterThan(0);
  });

  it("never marks a possible-inconsistency group safe", async () => {
    const mixedText =
      "We need red, green and blue. We want red, green and blue. They chose red, green and blue. We like red, green, and blue. We prefer red, green, and blue.";
    const { report } = await reportFor(mixedText, profileWith());
    const group = report.variantGroups.find(
      (entry) => entry.groupKey === "typography:serial-comma",
    );
    expect(group?.safeOneClick).toBe(false);
    expect(group?.profileExpectation).toEqual({ mode: "silent" });
    const findings = report.findings.filter(
      (finding) => finding.ruleId === "language/variantSerialComma",
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(
      findings.every(
        (finding) => finding.deterministic?.classification === "possible_inconsistency",
      ),
    ).toBe(true);
    expect(findings.every((finding) => finding.deterministic?.safeBatchKey === undefined)).toBe(
      true,
    );
  });

  it("never marks a non-low-risk family safe", async () => {
    const { report } = await reportFor("The route is 5 km, 6 km and 7 kilometres.", profileWith());
    expect(
      report.variantGroups.find((entry) => entry.groupKey === "units:kilometre"),
    ).toMatchObject({
      family: "units",
      status: "mixed",
      safeOneClick: false,
    });
  });
});

describe("typography exactness per group", () => {
  it("is lossless for the quote, apostrophe, ellipsis and dash groups only", () => {
    expect(TYPOGRAPHY_ADAPTER.exactRender).toBe(false);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:double-quotes")).toBe(true);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:apostrophes")).toBe(true);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:ellipsis")).toBe(true);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:dash-role")).toBe(true);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:em-dash-spacing")).toBe(true);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:outer-quotes")).toBe(false);
    expect(TYPOGRAPHY_ADAPTER.exactRenderForGroup?.("typography:serial-comma")).toBe(false);
  });

  it("tags internal exact-render typography findings with a safe batch key", async () => {
    const { report } = await reportFor(
      "The plan - approved - stands \u2014 and the range 10\u201320 is closed.",
    );
    expect(
      report.variantGroups.find((entry) => entry.groupKey === "typography:dash-role"),
    ).toMatchObject({ status: "mixed", safeOneClick: false });
    const findings = report.findings.filter(
      (finding) =>
        finding.ruleId === "language/variantTypography" &&
        finding.deterministic?.groupKey === "typography:dash-role",
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((finding) => finding.deterministic?.safeBatchKey !== undefined)).toBe(
      true,
    );
  });
});
