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

describe("document-only policy", () => {
  it("builds a minimal schema-valid deterministic profile, governance and resolved policy", () => {
    const policy = documentOnlyPolicy();

    expect(policy.profile.kind).toBe("deterministic");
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
});
