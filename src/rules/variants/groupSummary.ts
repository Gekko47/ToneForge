/**
 * Per-group summaries and resolution options (Batch 18 / R §5.1.4).
 *
 * Forms are sorted by count then first appearance and capped at four for display;
 * `otherCount` preserves the full occurrence total. Resolution options carry
 * counts and availability without building findings — Batch 21/23 turns a choice
 * into exact occurrences through the reviewed-apply path.
 */
import { z } from "zod";
import type { DeterministicClassification, Finding } from "../../core/domain/Finding";
import { ruleForSource } from "../../core/domain/GovernanceProfile";
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { withheldByRule } from "../../core/domain/withheldByRule";
import { renderOccurrence, rendersGroupExactly, type VariantFamilyAdapter } from "./adapter";
import { decideGroup } from "./decide";
import { ruleInfoFor } from "./resolutionRules";
import type { VariantGroupTally, VariantTally } from "./tally";
import {
  VariantFamilySchema,
  VariantGroupStatusSchema,
  VariantProfileExpectationSchema,
  type VariantFamily,
  type VariantOccurrence,
  type VariantProfileExpectation,
} from "./types";

export { VariantProfileExpectationSchema };

export const VariantFormSummarySchema = z.object({
  formId: z.string().trim().min(1),
  label: z.string().trim().min(1),
  count: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
  example: z.string(),
});
export type VariantFormSummary = z.infer<typeof VariantFormSummarySchema>;

const ResolutionOptionIdSchema = z.union([
  z.enum(["follow_profile", "follow_document", "update_profile"]),
  z
    .string()
    .trim()
    .regex(/^adopt_form:.+$/u, "adopt_form id must name a form"),
]);

export const ResolutionOptionSchema = z.object({
  id: ResolutionOptionIdSchema,
  label: z.string().trim().min(1),
  changeCount: z.number().int().nonnegative(),
  manualCount: z.number().int().nonnegative(),
  available: z.boolean(),
  unavailableReason: z.string().trim().min(1).optional(),
});
export type ResolutionOption = z.infer<typeof ResolutionOptionSchema>;

export const VariantGroupSummarySchema = z.object({
  groupKey: z.string().trim().min(1),
  family: VariantFamilySchema,
  label: z.string().trim().min(1),
  forms: z.array(VariantFormSummarySchema).max(4),
  dominant: z.string().trim().min(1).nullable(),
  otherCount: z.number().int().nonnegative(),
  profileExpectation: VariantProfileExpectationSchema,
  status: VariantGroupStatusSchema,
  nonExemptCount: z.number().int().nonnegative(),
  exemptCount: z.number().int().nonnegative(),
  resolutions: z.array(ResolutionOptionSchema),
  /** True only when one press may apply every correction safely. */
  safeOneClick: z.boolean(),
  /** Set when no style profile exists, so nothing is said about one. */
  noProfile: z.boolean().optional(),
});
export type VariantGroupSummary = z.infer<typeof VariantGroupSummarySchema>;

/** Families whose exact-render corrections may be batch-approved (R §5.1.4). */
export const VARIANT_LOW_RISK_FAMILIES: readonly VariantFamily[] = ["spelling", "typography"];
const LOW_RISK_FAMILIES: ReadonlySet<VariantFamily> = new Set(VARIANT_LOW_RISK_FAMILIES);

export interface VariantSafeBatchCondition {
  readonly family: VariantFamily;
  readonly groupKey: string;
  readonly targetFormId: string;
  readonly classification: DeterministicClassification;
  readonly rendersExactly: boolean;
}

/**
 * The one canonical safe-batch key for an occurrence hypothesis, or undefined
 * when the conditions never permit a batch (R §5.1.4). Manual renders,
 * possible inconsistencies and non-low-risk families are never marked safe.
 */
export function variantSafeBatchKey(condition: VariantSafeBatchCondition): string | undefined {
  if (!LOW_RISK_FAMILIES.has(condition.family)) return undefined;
  if (condition.classification === "possible_inconsistency") return undefined;
  if (!condition.rendersExactly) return undefined;
  return `variant:${condition.groupKey}:${condition.targetFormId}`;
}

type ResolutionOptionId = ResolutionOption["id"];

function changeLabel(total: number, target: "profile" | "document"): string {
  const noun = total === 1 ? "occurrence" : "occurrences";
  return `Change ${total} ${noun} to match ${target === "profile" ? "your profile" : "the document"}`;
}

function resolution(
  id: ResolutionOptionId,
  label: string,
  changeCount: number,
  manualCount: number,
  unavailableReason?: string,
): ResolutionOption {
  return {
    id,
    label,
    changeCount,
    manualCount,
    available: unavailableReason === undefined,
    ...(unavailableReason === undefined ? {} : { unavailableReason }),
  };
}

function renderCounts(
  occurrences: readonly VariantOccurrence[],
  targetFormId: string,
  adapter: VariantFamilyAdapter | undefined,
): { changeCount: number; manualCount: number } {
  let changeCount = 0;
  let manualCount = 0;
  occurrences.forEach((occurrence) => {
    if (adapter === undefined || occurrence.readOnly === true) {
      manualCount += 1;
      return;
    }
    const rendered = renderOccurrence(adapter, occurrence, targetFormId);
    if ("exact" in rendered) changeCount += 1;
    else manualCount += 1;
  });
  return { changeCount, manualCount };
}

function followProfileOption(
  group: VariantGroupTally,
  adapter: VariantFamilyAdapter | undefined,
  expectation: VariantProfileExpectation,
): ResolutionOption {
  if (expectation.mode !== "single") {
    return resolution(
      "follow_profile",
      "Match your profile",
      0,
      0,
      "The profile does not name one expected form",
    );
  }
  const targets = group.occurrences.filter((item) => item.formId !== expectation.formId);
  if (targets.length === 0) {
    return resolution(
      "follow_profile",
      "Match your profile",
      0,
      0,
      "The document already matches your profile",
    );
  }
  const counts = renderCounts(targets, expectation.formId, adapter);
  return resolution(
    "follow_profile",
    changeLabel(targets.length, "profile"),
    counts.changeCount,
    counts.manualCount,
  );
}

function followDocumentOption(
  group: VariantGroupTally,
  adapter: VariantFamilyAdapter | undefined,
  dominant: string | null,
): ResolutionOption {
  if (dominant === null) {
    return resolution(
      "follow_document",
      "Match the document",
      0,
      0,
      "The document does not favour one form",
    );
  }
  const targets = group.occurrences.filter((item) => item.formId !== dominant);
  if (targets.length === 0) {
    return resolution(
      "follow_document",
      "Match the document",
      0,
      0,
      "The document already uses one form",
    );
  }
  const counts = renderCounts(targets, dominant, adapter);
  return resolution(
    "follow_document",
    changeLabel(targets.length, "document"),
    counts.changeCount,
    counts.manualCount,
  );
}

function adoptFormOptions(
  group: VariantGroupTally,
  adapter: VariantFamilyAdapter | undefined,
  expectation: VariantProfileExpectation,
  dominant: string | null,
): ResolutionOption[] {
  // A house rule settles the form. Without one the author may prefer the rarer form.
  if (expectation.mode === "single" && dominant !== null) return [];
  return group.forms.slice(0, 4).map((form) => {
    const id: ResolutionOptionId = `adopt_form:${form.formId}`;
    const label = adapter?.formLabel?.(form.formId, group.groupKey) ?? form.formId;
    const targets = group.occurrences.filter((item) => item.formId !== form.formId);
    if (targets.length === 0) {
      return resolution(
        id,
        `Use "${label}" throughout`,
        0,
        0,
        "The document already uses this form",
      );
    }
    const counts = renderCounts(targets, form.formId, adapter);
    const noun = targets.length === 1 ? "occurrence" : "occurrences";
    return resolution(
      id,
      `Change ${targets.length} ${noun} to use "${label}" throughout`,
      counts.changeCount,
      counts.manualCount,
    );
  });
}

function updateProfileOption(
  adapter: VariantFamilyAdapter | undefined,
  dominant: string | null,
  groupKey: string,
): ResolutionOption {
  const label = "Update your profile to match the document";
  if (dominant === null) {
    return resolution("update_profile", label, 0, 0, "The document does not favour one form");
  }
  if (adapter?.profilePatch === undefined || adapter.profilePatch(dominant, groupKey) === null) {
    return resolution(
      "update_profile",
      label,
      0,
      0,
      "The profile cannot express this preference yet",
    );
  }
  return resolution("update_profile", label, 0, 0);
}

function isSafeOneClick(
  group: VariantGroupTally,
  adapter: VariantFamilyAdapter | undefined,
  status: VariantGroupSummary["status"],
  expectation: VariantProfileExpectation,
  findings: readonly Pick<Finding, "deterministic">[],
): boolean {
  if (adapter === undefined) return false;
  if (!LOW_RISK_FAMILIES.has(group.family)) return false;
  if (status !== "mixed" && status !== "profile_conflict") return false;
  if (expectation.mode !== "single") return false;
  if (!rendersGroupExactly(adapter, group.groupKey)) return false;
  const matching = findings.filter((finding) => finding.deterministic?.groupKey === group.groupKey);
  if (
    matching.some(
      (finding) =>
        finding.deterministic?.safeBatchKey === undefined ||
        finding.deterministic.classification === "possible_inconsistency",
    )
  ) {
    return false;
  }
  const targets = group.occurrences.filter(
    (occurrence) => occurrence.formId !== expectation.formId,
  );
  if (targets.length === 0) return false;
  return targets.every(
    (occurrence) => "exact" in renderOccurrence(adapter, occurrence, expectation.formId),
  );
}

function summariseOneGroup(
  group: VariantGroupTally,
  adapter: VariantFamilyAdapter | undefined,
  policy: ResolvedPolicy,
  findings: readonly Pick<Finding, "deterministic">[],
): VariantGroupSummary {
  const expectation: VariantProfileExpectation = adapter?.profileExpectation(
    policy,
    group.groupKey,
  ) ?? {
    mode: "silent",
  };
  const decision = decideGroup({ forms: group.forms, profileExpectation: expectation });
  const displayed = group.forms.slice(0, 4);
  const forms: VariantFormSummary[] = displayed.map((form) => ({
    formId: form.formId,
    label: adapter?.formLabel?.(form.formId, group.groupKey) ?? form.formId,
    count: form.count,
    share: decision.nonExemptCount === 0 ? 0 : form.count / decision.nonExemptCount,
    example: form.example,
  }));
  const shownTotal = displayed.reduce((sum, form) => sum + form.count, 0);
  const rule = ruleForSource(policy.rules, ruleInfoFor(group).category);
  const withheld = withheldByRule(rule);
  const changes: ResolutionOption[] = [
    followProfileOption(group, adapter, expectation),
    followDocumentOption(group, adapter, decision.dominant),
    ...adoptFormOptions(group, adapter, expectation, decision.dominant),
  ];
  const resolutions: ResolutionOption[] = [
    ...changes.map((option) =>
      withheld === null || !option.available
        ? option
        : { ...option, available: false, unavailableReason: withheld },
    ),
    updateProfileOption(adapter, decision.dominant, group.groupKey),
  ];
  return {
    ...(policy.profileFree === true ? { noProfile: true } : {}),
    groupKey: group.groupKey,
    family: group.family,
    label: adapter?.groupLabel?.(group.groupKey) ?? group.groupKey,
    forms,
    dominant: decision.dominant,
    otherCount: Math.max(0, decision.nonExemptCount - shownTotal),
    profileExpectation: expectation,
    status: decision.status,
    nonExemptCount: decision.nonExemptCount,
    exemptCount: group.exemptCount,
    resolutions,
    safeOneClick:
      withheld === null &&
      rule?.severity !== "mandatory" &&
      isSafeOneClick(group, adapter, decision.status, expectation, findings),
  };
}

/** Build the public summaries for every tallied group, in first-seen order. */
export function summariseGroups(
  tally: VariantTally,
  adapters: readonly VariantFamilyAdapter[],
  policy: ResolvedPolicy,
  existingFindings: readonly Pick<Finding, "deterministic">[] = [],
): VariantGroupSummary[] {
  const byFamily = new Map<VariantFamily, VariantFamilyAdapter>();
  adapters.forEach((adapter) => {
    if (!byFamily.has(adapter.family)) byFamily.set(adapter.family, adapter);
  });
  return tally.groups.map((group) =>
    summariseOneGroup(group, byFamily.get(group.family), policy, existingFindings),
  );
}
