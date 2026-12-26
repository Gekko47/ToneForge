/**
 * Chosen variant resolution → exact correctable findings and manual edits (Batch 23 / R:B2.12).
 *
 * `buildResolution(summary, optionId, occurrences)` turns the user's choice for
 * one group into findings that go through the ordinary planner and reviewed-apply
 * path. An occurrence the family adapter cannot render exactly is reported in
 * `manual` with its reason and location instead of being guessed. `update_profile`
 * emits no document finding; it returns the adapter's profile patch when one
 * exists. Findings carry `safeBatchKey` only for an exact-render low-risk family.
 */
import { v4 as uuidv4 } from "uuid";
import type { DeterministicClassification, Finding } from "../../core/domain/Finding";
import { READ_ONLY_TEXT_REASON } from "../protection";
import type { ProfilePatch, VariantFamily, VariantOccurrence } from "./types";
import {
  renderOccurrence,
  rendersGroupExactly,
  type VariantFamilyAdapter,
  type VariantRenderContext,
} from "./adapter";
import { variantSafeBatchKey, type VariantGroupSummary } from "./groupSummary";
import { VARIANT_ADAPTERS } from "./registry";
import { ruleInfoFor } from "./resolutionRules";

export { ruleInfoFor, type RuleInfo } from "./resolutionRules";

export interface VariantManualEdit {
  readonly before: string;
  readonly reason: string;
  readonly location: {
    readonly nodeId: string;
    readonly documentStart: number;
    readonly documentEnd: number;
  };
}

export interface VariantResolution {
  readonly findings: Finding[];
  readonly manual: VariantManualEdit[];
  readonly profilePatch?: ProfilePatch;
}

export interface BuildResolutionOptions {
  readonly adapters?: readonly VariantFamilyAdapter[];
  /** Existing policy findings; used only by `mergeResolutionFindings` callers. */
  readonly existingFindings?: readonly Finding[];
}

function adapterFor(
  family: VariantFamily,
  adapters: readonly VariantFamilyAdapter[],
): VariantFamilyAdapter | undefined {
  return adapters.find((adapter) => adapter.family === family);
}

function optionUnavailable(summary: VariantGroupSummary, optionId: string): boolean {
  const option = summary.resolutions.find((entry) => entry.id === optionId);
  return option !== undefined && !option.available;
}

function groupOccurrences(
  summary: VariantGroupSummary,
  occurrences: readonly VariantOccurrence[],
): VariantOccurrence[] {
  return occurrences.filter(
    (occurrence) =>
      occurrence.groupKey === summary.groupKey &&
      occurrence.family === summary.family &&
      occurrence.exempt === undefined,
  );
}

/** A form's name for the author, also when the document never uses that form. */
export function formLabelOf(
  summary: Pick<VariantGroupSummary, "family" | "groupKey">,
  formId: string,
  adapter: VariantFamilyAdapter | undefined = adapterFor(summary.family, VARIANT_ADAPTERS),
): string {
  return adapter?.formLabel?.(formId, summary.groupKey) ?? formId;
}

function targetForm(summary: VariantGroupSummary, optionId: string): string | null {
  if (optionId === "follow_profile") {
    return summary.profileExpectation.mode === "single" ? summary.profileExpectation.formId : null;
  }
  if (optionId === "follow_document") return summary.dominant;
  if (optionId.startsWith("adopt_form:")) {
    const target = optionId.slice("adopt_form:".length);
    if (target.length === 0) return null;
    const known =
      summary.forms.some((form) => form.formId === target) ||
      summary.forms.length === 0 ||
      summary.dominant === target;
    return known ? target : null;
  }
  return null;
}

function classificationFor(
  summary: VariantGroupSummary,
  target: string,
): DeterministicClassification {
  const expectation = summary.profileExpectation;
  if (expectation.mode === "single" && expectation.formId === target) return "policy_violation";
  if (expectation.mode === "one_of" && expectation.formIds.includes(target)) {
    return "policy_violation";
  }
  return "internal_inconsistency";
}

function messageFor(optionId: string, before: string, after: string, targetLabel: string): string {
  if (optionId === "follow_profile") {
    return `Change "${before}" to "${after}" to match your profile.`;
  }
  if (optionId === "follow_document") {
    return `Change "${before}" to "${after}" to match the document.`;
  }
  return `Change "${before}" to "${after}" to use "${targetLabel}" throughout.`;
}

function resolutionFinding(input: {
  occurrence: VariantOccurrence;
  expected: string;
  summary: VariantGroupSummary;
  optionId: string;
  adapter: VariantFamilyAdapter | undefined;
  targetFormId: string;
}): Finding {
  const { occurrence, expected, summary, optionId, adapter, targetFormId } = input;
  const rule = ruleInfoFor(summary);
  const classification = classificationFor(summary, targetFormId);
  const safeBatchKey = variantSafeBatchKey({
    family: summary.family,
    groupKey: summary.groupKey,
    targetFormId,
    classification,
    rendersExactly: adapter !== undefined && rendersGroupExactly(adapter, summary.groupKey),
  });
  const targetLabel = formLabelOf(summary, targetFormId, adapter);
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: rule.category,
    range: {
      start: occurrence.documentStart,
      end: occurrence.documentEnd,
      unit: "character",
    },
    message: messageFor(optionId, occurrence.text, expected, targetLabel),
    severity: "warning",
    evidence: occurrence.text,
    confidence: 1,
    ruleId: rule.ruleId,
    nodeIds: [occurrence.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actionable: true,
    actual: occurrence.text,
    expected,
    precondition: { kind: "text", expectedText: occurrence.text },
    deterministic: {
      profilePath: rule.profilePath,
      actual: occurrence.text,
      expected,
      occurrenceGroupKey: `${rule.ruleId}|${occurrence.family}|${occurrence.groupKey}`,
      groupKey: occurrence.groupKey,
      classification,
      correctionAvailable: true,
      ...(safeBatchKey === undefined ? {} : { safeBatchKey }),
    },
  };
}

function buildForTarget(input: {
  summary: VariantGroupSummary;
  optionId: string;
  targetFormId: string;
  occurrences: readonly VariantOccurrence[];
  adapter: VariantFamilyAdapter | undefined;
  context?: VariantRenderContext;
}): VariantResolution {
  const { summary, optionId, targetFormId, occurrences, adapter, context } = input;
  const findings: Finding[] = [];
  const manual: VariantManualEdit[] = [];
  occurrences.forEach((occurrence) => {
    if (occurrence.formId === targetFormId) return;
    const rendered =
      occurrence.readOnly === true
        ? { manual: READ_ONLY_TEXT_REASON }
        : adapter === undefined
          ? { manual: "No renderer is available for this style family." }
          : renderOccurrence(adapter, occurrence, targetFormId, context);
    if ("exact" in rendered) {
      findings.push(
        resolutionFinding({
          occurrence,
          expected: rendered.text,
          summary,
          optionId,
          adapter,
          targetFormId,
        }),
      );
      return;
    }
    manual.push({
      before: occurrence.text,
      reason: rendered.manual,
      location: {
        nodeId: occurrence.nodeId,
        documentStart: occurrence.documentStart,
        documentEnd: occurrence.documentEnd,
      },
    });
  });
  return { findings, manual };
}

/**
 * Build the exact document changes for one chosen option on one variant group.
 *
 * Unavailable options and options that match nothing return empty findings and
 * manual lists. `update_profile` never returns a document finding; it returns
 * the adapter's profile patch when the profile can express the dominant form.
 */
export function buildResolution(
  summary: VariantGroupSummary,
  optionId: string,
  occurrences: readonly VariantOccurrence[],
  options: BuildResolutionOptions = {},
): VariantResolution {
  const adapters = options.adapters ?? VARIANT_ADAPTERS;
  const adapter = adapterFor(summary.family, adapters);
  const scoped = groupOccurrences(summary, occurrences);

  if (optionUnavailable(summary, optionId)) return { findings: [], manual: [] };

  if (optionId === "update_profile") {
    if (summary.dominant === null) return { findings: [], manual: [] };
    const patch = adapter?.profilePatch?.(summary.dominant, summary.groupKey) ?? null;
    if (patch === null) return { findings: [], manual: [] };
    return { findings: [], manual: [], profilePatch: patch };
  }

  const target = targetForm(summary, optionId);
  if (target === null) return { findings: [], manual: [] };
  const context = adapter?.renderContext?.(occurrences);
  return buildForTarget({
    summary,
    optionId,
    targetFormId: target,
    occurrences: scoped,
    adapter,
    ...(context === undefined ? {} : { context }),
  });
}

function rangeKey(finding: Finding): string {
  return `${finding.range.unit}:${finding.range.start}:${finding.range.end}`;
}

/**
 * Combine existing findings with resolution findings, keeping one finding per range.
 * The resolution finding (the correctable one) wins over an existing policy finding.
 */
export function mergeResolutionFindings(
  existing: readonly Finding[],
  resolution: readonly Finding[],
): Finding[] {
  const replaced = new Set(resolution.map(rangeKey));
  return [...existing.filter((finding) => !replaced.has(rangeKey(finding))), ...resolution];
}
