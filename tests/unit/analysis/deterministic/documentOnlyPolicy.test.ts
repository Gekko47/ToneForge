import { describe, expect, it } from "vitest";
import {
  DOCUMENT_ONLY_RULE_IDS,
  documentOnlyClassification,
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { allRules, ruleById } from "../../../../src/analysis/deterministic/ruleRegistry";
import { classificationOf } from "../../../../src/analysis/deterministic/contracts";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { SAMPLE_PROFILE } from "../../../fixtures/sampleDocs";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_TEXT,
} from "../../../fixtures/noProfileDocument";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { buildStyleSummaryRows } from "../../../../src/taskpane/workspace/presenters/styleGroupSummary";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

describe("document-only policy", () => {
  it("builds a minimal schema-valid deterministic profile, governance and resolved policy", () => {
    const policy = documentOnlyPolicy();

    expect(policy.profile.kind).toBe("deterministic");
    expect(policy.profileFree).toBe(true);
    expect(policy.profile.id).toBe("00000000-0000-4000-8000-000000000013");
    expect(policy.profile.revision).toBe(1);
    expect(policy.governance.style.id).toBe(policy.profile.id);
    expect(policy.provenance.profileId).toBe(policy.profile.id);
    expect(policy.provenance.governanceId).toBe(policy.governance.id);
    expect(policy.scope.includeBody).toBe(true);
    expect(policy.language.delimiterPairing).toBe(true);
    expect(policy.structure.reportEmptyHeadings).toBe(true);
    expect(policy.structure.reportUnknownStyles).toBe(true);
  });

  it("exports the verified Phase 2 profile-free rules and their classifications", () => {
    expect([...DOCUMENT_ONLY_RULE_IDS].sort()).toEqual(
      allRules()
        .filter((rule) => rule.requiresProfile === false)
        .map((rule) => rule.id)
        .sort(),
    );
    DOCUMENT_ONLY_RULE_IDS.forEach((id) => {
      expect(ruleById(id)?.requiresProfile).toBe(false);
    });
    expect(documentOnlyClassification("language/delimiterPairing")).toBe("internal_inconsistency");
    expect(documentOnlyClassification("language/dateAmbiguous")).toBe("possible_inconsistency");
    expect(documentOnlyClassification("integrity/emptyHeading")).toBe("internal_inconsistency");
    expect(documentOnlyClassification("integrity/unknownStyle")).toBe("internal_inconsistency");
    expect(documentOnlyClassification("typography/dashes")).toBeUndefined();
  });

  it("filters rules to only those that declare they need no profile", () => {
    expect(profileFreeRuleFilter({ id: "language/delimiterPairing", requiresProfile: false })).toBe(
      true,
    );
    expect(profileFreeRuleFilter({ id: "typography/dashes" })).toBe(false);
    expect(profileFreeRuleFilter({ id: "typography/dashes", requiresProfile: true })).toBe(false);
  });
});

async function documentOnlyReportFor(text: string) {
  const policy = documentOnlyPolicy();
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile: policy.profile });
  return runDeterministicReview({
    context: ruleContext.context,
    resolvedPolicy: policy,
    ruleFilter: profileFreeRuleFilter,
  });
}

describe("document-only review", () => {
  it("reports the profile-free findings on the no-profile fixture with zero policy violations", async () => {
    const report = await runDeterministicReview({
      context: createNoProfileDocumentContext(),
      resolvedPolicy: documentOnlyPolicy(),
      ruleFilter: profileFreeRuleFilter,
    });

    const categories = report.findings.map((finding) => finding.category);
    expect(categories).toContain("language.delimiterPairing");
    expect(categories).toContain("language.date.ambiguous");
    expect(categories).toContain("formatting.emptyHeading");
    expect(categories).toContain("formatting.unknownStyle");
    expect(
      report.findings.every((finding) => classificationOf(finding) !== "policy_violation"),
    ).toBe(true);
    expect(report.summary.byClassification.policy_violation).toBe(0);
    expect(report.summary.byClassification.internal_inconsistency).toBeGreaterThan(0);
    expect(report.summary.byClassification.possible_inconsistency).toBeGreaterThan(0);
    expect(categories).not.toContain("typography.emDash");
    expect(categories).not.toContain("language.date.format");
    expect(categories).not.toContain("structure.headingHierarchy");
  });

  it("records every skipped rule group with the profile reason", async () => {
    const report = await runDeterministicReview({
      context: createNoProfileDocumentContext(),
      resolvedPolicy: documentOnlyPolicy(),
      ruleFilter: profileFreeRuleFilter,
    });

    expect(report.coverage.skippedRuleGroups.length).toBeGreaterThan(0);
    expect(
      report.coverage.skippedRuleGroups.every(
        (entry) => entry.reason === "requires a style profile",
      ),
    ).toBe(true);
    const groups = report.coverage.skippedRuleGroups.map((entry) => entry.group);
    expect(new Set(groups)).toEqual(new Set(["language", "typography", "formatting", "structure"]));
  });

  it("leaves profile-present behaviour unchanged and skips no rule groups", async () => {
    const profile = SAMPLE_PROFILE;
    const report = await runDeterministicReview({
      context: createNoProfileDocumentContext({
        profile,
        policy: createGovernanceProfile(profile),
      }),
    });

    expect(report.coverage.skippedRuleGroups).toEqual([]);
    expect(report.profileId).toBe(profile.id);
    expect(NO_PROFILE_TEXT.length).toBeGreaterThan(0);
  });

  it("keeps typography expectations silent for a straight-quote-only document", async () => {
    const report = await documentOnlyReportFor('He said "yes" and "no".');
    const group = report.variantGroups.find(
      (entry) => entry.groupKey === "typography:double-quotes",
    );
    expect(group).toBeDefined();
    expect(group?.profileExpectation).toEqual({ mode: "silent" });
    expect(group?.status).not.toBe("profile_conflict");
    const rows = buildStyleSummaryRows(report);
    expect(rows.some((row) => row.profileSummary.includes("Your profile expects"))).toBe(false);
  });

  it("still reports mixed profile-free typography forms as internal inconsistencies", async () => {
    const report = await documentOnlyReportFor('He said "yes" and "more" and \u201cno\u201d.');
    const quoteFindings = report.findings.filter(
      (finding) =>
        finding.ruleId === "language/variantTypography" &&
        finding.deterministic?.groupKey === "typography:double-quotes",
    );
    expect(quoteFindings.length).toBeGreaterThan(0);
    expect(
      quoteFindings.every((finding) => classificationOf(finding) === "internal_inconsistency"),
    ).toBe(true);
    expect(report.summary.byClassification.policy_violation).toBe(0);
  });

  it("keeps profile-aware typography expectations and skips internal quoting findings", async () => {
    const base = createEmptyProfile("Profile aware");
    const profile = StyleProfileSchema.parse({
      ...base,
      typography: { ...base.typography, doubleQuotes: "straight" },
    });
    const ruleContext = makeRuleContext({
      nodes: [makeNode('He said "yes" and "more" and \u201cno\u201d.', 0)],
      profile,
    });
    const report = await runDeterministicReview({ context: ruleContext.context });
    const group = report.variantGroups.find(
      (entry) => entry.groupKey === "typography:double-quotes",
    );
    expect(group?.profileExpectation).toEqual({ mode: "single", formId: "straight" });
    expect(
      report.findings.some(
        (finding) =>
          finding.ruleId === "language/variantTypography" &&
          finding.deterministic?.groupKey === "typography:double-quotes",
      ),
    ).toBe(false);

    const defaultReport = await runDeterministicReview({
      context: makeRuleContext({
        nodes: [makeNode('He said "yes".', 0)],
        profile: createEmptyProfile("Default"),
      }).context,
    });
    expect(
      defaultReport.variantGroups.find((entry) => entry.groupKey === "typography:double-quotes"),
    ).toMatchObject({
      status: "profile_conflict",
      profileExpectation: { mode: "single", formId: "curly" },
    });
  });
});
