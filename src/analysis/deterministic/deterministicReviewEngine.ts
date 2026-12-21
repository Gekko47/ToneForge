/**
 * The deterministic review engine.
 *
 * Spec §3.1. The single entry point for Deterministic Review, and the only
 * path that produces a `DeterministicReviewReport`.
 *
 * **What is deliberately absent.** There is no `includeRawText` option and no
 * provider parameter, and the module cannot import `ai` — the ESLint scope over
 * `src/analysis/deterministic/**` makes that a build failure rather than a
 * review comment. The old `checkConsistency` carried both, and the semantic
 * branch behind them was unreachable: no production caller passed
 * `includeRawText`. Deleting it removes a claim the code could not back.
 *
 * Boundary rule: this module reads an `AnalysisContext` and produces findings.
 * It never calls `Word.run` and never mutates the document.
 */

import { deterministicProfileOf } from "../../core/domain/StyleProfile";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { resolveResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import type { AnalysisContext } from "../analysisContext";
import { unifyFindings } from "../unifiedFindings";
import {
  asDeterministicFinding,
  classificationOf,
  DeterministicReviewReportSchema,
  DeterministicReviewSummarySchema,
  isCorrectable,
  metadataOf,
  type DeterministicFinding,
  type DeterministicFindingGroup,
  type DeterministicReviewOptions,
  type DeterministicReviewReport,
  type DeterministicReviewSummary,
  type DeterministicRuleContext,
  type ScopeKind,
} from "./contracts";
import { buildDeterministicCoverage } from "./coverage";
import { allRules, ruleByCategory, type DeterministicRule, type RuleGroup } from "./ruleRegistry";
import * as ruleMetadata from "./ruleMetadata";
import { buildVariantReport } from "./variantReport";

/**
 * The scope kinds each rule group applies to.
 *
 * A group is skipped entirely when none of its scopes is in the examined set.
 * Without it, a text rule would run over a document whose text acquisition
 * failed and report findings against text it could not read.
 */
const GROUP_SCOPES: Readonly<Record<RuleGroup, readonly ScopeKind[]>> = {
  language: ["body", "headersFooters"],
  typography: ["body", "headersFooters"],
  formatting: ["body", "headings", "lists", "tables", "sections", "headersFooters"],
  structure: ["body", "headings"],
  integrity: ["body", "headings"],
};

/**
 * The three buckets spec §22 shows as separate cards.
 *
 * A fourth for integrity findings was considered and rejected: a category a
 * reader has no vocabulary for, alone in its own card, teaches them nothing and
 * gives the header a number they cannot place.
 */
function groupOf(finding: DeterministicFinding): "language" | "formatting" | "structure" {
  if (finding.kind === "formatting") {
    /*
     * Heading hierarchy moved to the `structure.` namespace (E8). The empty- and
     * unknown-style findings stay under `formatting.` but are still outline facts
     * for the reader, so both families bucket as structure.
     */
    return finding.category.startsWith("structure.") ||
      finding.category.startsWith("formatting.heading") ||
      finding.category.startsWith("formatting.empty") ||
      finding.category.startsWith("formatting.unknown")
      ? "structure"
      : "formatting";
  }
  return "language";
}

/** The severity and actionability counts the report carries. */
export function summarize(findings: readonly DeterministicFinding[]): DeterministicReviewSummary {
  const summary = DeterministicReviewSummarySchema.parse({});
  findings.forEach((finding) => {
    summary.total += 1;
    summary.bySeverity[finding.severity] += 1;
    summary.byClassification[classificationOf(finding)] += 1;
    if (isCorrectable(finding)) summary.actionable += 1;
    else summary.reportedOnly += 1;
    summary.byCategoryGroup[groupOf(finding)] += 1;
  });
  return summary;
}

/**
 * Group equivalent findings so the user can approve a run of them at once.
 *
 * Spec §13 permits batch approval only when the occurrences are the same rule
 * with the same expected correction, no conflicts, no protected targets, risk
 * within policy, and the correction semantically neutral. The first three are
 * checkable here; the last two are the planner's and the adapter's to answer at
 * apply time, so the group records the verdict it *can* reach and the plan gate
 * still refuses anything it cannot prove.
 *
 * A group of one is always safe: approving one occurrence is approving it.
 */
export function groupFindings(
  findings: readonly DeterministicFinding[],
  protectedNodeIds: ReadonlySet<string>,
): DeterministicFindingGroup[] {
  const buckets = new Map<string, DeterministicFinding[]>();
  findings.forEach((finding) => {
    const metadata = metadataOf(finding);
    // The occurrence group key, not the category: a category can hold both
    // "spacing is tight" and "spacing is loose", which are two corrections
    // that must never be approved together.
    const key = metadata.occurrenceGroupKey ?? `${finding.category}|${metadata.profilePath}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(finding);
    else buckets.set(key, [finding]);
  });

  return Array.from(buckets.entries()).map(([key, occurrences]) => {
    const [first] = occurrences;
    if (first === undefined) {
      throw new Error("A finding group cannot be built from an empty bucket");
    }
    const metadata = metadataOf(first);
    const nodeIds = occurrences.flatMap((finding) => finding.nodeIds);
    const protectedOccurrence = nodeIds.some((nodeId) => protectedNodeIds.has(nodeId));
    const differingExpected = occurrences.some(
      (finding) =>
        JSON.stringify(metadataOf(finding).expected) !== JSON.stringify(metadata.expected),
    );
    const singleRule = occurrences.every((finding) => finding.ruleId === first.ruleId);
    const single = occurrences.length === 1;
    const sameBatchKey = occurrences.every(
      (finding) => metadataOf(finding).safeBatchKey === metadata.safeBatchKey,
    );

    let safeBatchApproval = true;
    let batchRefusalReason: string | undefined;
    if (!singleRule) {
      safeBatchApproval = false;
      batchRefusalReason = "these occurrences come from more than one rule";
    } else if (differingExpected) {
      safeBatchApproval = false;
      batchRefusalReason = "these occurrences do not share one correction";
    } else if (protectedOccurrence) {
      safeBatchApproval = false;
      batchRefusalReason = "one of these occurrences is in a protected range";
    } else if (!single && metadata.safeBatchKey === undefined) {
      // No declared batch key means the rule never asserted the correction is
      // semantically neutral. One occurrence needs no such assertion; several
      // do, and assuming it would be the unsafe direction.
      safeBatchApproval = false;
      batchRefusalReason = "this rule has not declared these corrections safe to apply as a batch";
    }
    if (single) {
      safeBatchApproval = true;
      batchRefusalReason = undefined;
    }
    if (occurrences.some((finding) => classificationOf(finding) === "possible_inconsistency")) {
      safeBatchApproval = false;
      batchRefusalReason = "possible inconsistencies are never batch-approved";
    }
    if (!sameBatchKey && !single) {
      safeBatchApproval = false;
      /*
       * A reason, not just a verdict.
       *
       * Spec §15's rule is that a control the user cannot press must say why.
       * Disabling without a reason produces a disabled batch action whose
       * explanation is `undefined` — the control gives the reader nothing to
       * act on. An earlier refusal above is more specific and is kept.
       */
      batchRefusalReason ??=
        "these occurrences do not all declare the same safe correction to apply as a batch";
    }

    return {
      id: key,
      category: first.category,
      ruleId: first.ruleId ?? ruleByCategory(first.category)?.id ?? first.category,
      ...(metadata.expected === undefined ? {} : { expected: metadata.expected }),
      occurrenceIds: occurrences.map((finding) => finding.id),
      safeBatchApproval,
      ...(batchRefusalReason === undefined ? {} : { batchRefusalReason }),
    } satisfies DeterministicFindingGroup;
  });
}

/**
 * Run a deterministic review over an acquired document scope.
 *
 * Throws rather than returning an empty report when the profile is not
 * deterministic or a supplied policy belongs to a different profile: a report
 * built from the wrong profile would attribute every finding to a standard the
 * user never chose, which is worse than no report.
 */
export async function runDeterministicReview(
  options: DeterministicReviewOptions,
): Promise<DeterministicReviewReport> {
  const { context } = options;

  /*
   * The profile and policy checks come first, before anything about the text.
   *
   * They used to sit below the empty-document early return, so an empty document
   * skipped them entirely: a semantic profile produced a report attributed to a
   * deterministic standard the user never chose, and a `resolvedPolicy` resolved
   * from a *different* profile was applied without complaint. The document's
   * emptiness says nothing about which profile is legitimate.
   */
  assertDeterministicProfile(context.profile);
  const policy =
    options.resolvedPolicy === undefined
      ? resolveResolvedPolicy(context.profile, context.policy)
      : options.resolvedPolicy;
  if (policy.profile.id !== context.profile.id) {
    throw new Error(
      "runDeterministicReview received a resolvedPolicy resolved from a different StyleProfile",
    );
  }
  const skippedRuleGroups = ruleMetadata.summariseSkippedRuleGroups(allRules(), options.ruleFilter);

  if (context.text.trim().length === 0) {
    const examinedNodeIds = resolveExaminedNodeIds(context.nodes, options.examinedNodeIds);
    return buildReport({
      profile: policy.profile,
      policy,
      findings: [],
      /*
       * The incremental declaration travels here too.
       *
       * This branch built coverage with `{ context }` alone, so a narrowed run
       * over an empty window reported itself *complete* — the observer had
       * already narrowed `context.nodes`, so coverage's node-count arithmetic
       * is zero by construction and `incremental` was the only signal that this
       * run saw a fraction of the document. Dropping it here is how an
       * incremental scan was able to claim whole-document coverage.
       */
      coverage: ruleMetadata.withSkippedRuleGroups(
        buildDeterministicCoverage({
          context,
          examinedNodeIds,
          ...(options.incremental === undefined ? {} : { incremental: options.incremental }),
          ...(options.incrementalReason === undefined
            ? {}
            : { incrementalReason: options.incrementalReason }),
        }),
        skippedRuleGroups,
      ),
      context,
      ...(options.examinedNodeIds === undefined
        ? {}
        : { examinedNodeIds: options.examinedNodeIds }),
    });
  }

  const examinedNodeIds = resolveExaminedNodeIds(context.nodes, options.examinedNodeIds);
  /*
   * `incremental` and `incrementalReason` travel with the call rather than being
   * re-derived here. The observer narrows `context.nodes` to the examined nodes
   * before it calls, so coverage cannot detect the shortfall from the node
   * counts it is given — and a run that looked at one paragraph of fifty would
   * otherwise report itself complete. The caller's own words are also the
   * better blocker text: coverage would otherwise have to invent a sentence
   * about a scan it never saw.
   */
  const coverage = ruleMetadata.withSkippedRuleGroups(
    buildDeterministicCoverage({
      context,
      examinedNodeIds,
      ...(options.incremental === undefined ? {} : { incremental: options.incremental }),
      ...(options.incrementalReason === undefined
        ? {}
        : { incrementalReason: options.incrementalReason }),
    }),
    skippedRuleGroups,
  );
  const profile = deterministicProfileOf(policy.profile);
  const examinedNodeIdSet = new Set(examinedNodeIds);
  const examinedNodes = context.nodes.filter((node) => examinedNodeIdSet.has(node.nodeId));
  const allNodesExamined =
    examinedNodeIds.length >= new Set(context.nodes.map((node) => node.nodeId)).size;
  const ruleContext: DeterministicRuleContext = {
    /*
     * Rules see only what this run examined. A narrowed review that still handed
     * them the full document text and every acquired node would produce findings
     * outside the examined scope while reporting that scope as partial.
     */
    context: allNodesExamined ? context : restrictedRuleContext(context, examinedNodes),
    profile,
    policy,
    examinedNodes,
  };

  /*
   * Dispatch through the registry rather than calling the scanners here.
   *
   * Two things depend on this. Spec §11's audit reads `DETERMINISTIC_RULES`, so
   * an engine that bypassed it would let the audit pass while the engine ran a
   * different rule set — the audit would describe a registry nothing consults.
   * And a rule with no `analyze` is then genuinely *not run*, rather than
   * silently covered by a neighbouring scanner that happens to share its
   * categories.
   *
   * Each rule is gated on a scope the run actually examined, so a host that
   * served no text produces no text findings rather than findings against text
   * nobody read.
   */
  const protectedNodes = context.nodes.filter((node) => !node.includedInGovernance);
  const scopedFindings = narrowAll(
    allRules()
      .filter((rule) => ruleRuns(rule, coverage, context.text))
      .filter((rule) => options.ruleFilter?.(rule) ?? true)
      .flatMap((rule) =>
        rule.analyze === undefined
          ? []
          : rule
              .analyze(ruleContext)
              .map((finding) => ruleMetadata.attachRuleClassification(finding, rule)),
      ),
  )
    .filter((finding) => findingWithinExaminedScope(finding, examinedNodes, allNodesExamined))
    .filter((finding) => !findingTouchesProtectedSpan(finding, protectedNodes));
  const findings = narrowAll(unifyFindings({ deterministic: scopedFindings, formatting: [] }));

  return buildReport({
    profile: policy.profile,
    policy,
    findings,
    coverage,
    context,
    examinedNodeIds,
    ruleContext,
  });
}

/**
 * A context whose text and nodes are limited to the examined span.
 *
 * When the examined nodes carry document offsets, unexamined characters are
 * replaced with spaces so offsets stay document-absolute and no rule can match
 * text outside the run's scope.
 */
function restrictedRuleContext(
  context: AnalysisContext,
  examinedNodes: readonly DocumentNode[],
): AnalysisContext {
  const ranges = examinedNodes.flatMap((node) => {
    const source = node.sourceRange;
    if (
      source?.startOffset === undefined ||
      source.endOffset === undefined ||
      source.endOffset <= source.startOffset
    ) {
      return [];
    }
    return [
      {
        start: Math.max(0, Math.min(context.text.length, source.startOffset)),
        end: Math.max(0, Math.min(context.text.length, source.endOffset)),
      },
    ];
  });
  const restrictedText =
    ranges.length > 0
      ? context.text
          .split("")
          .map((character, index) =>
            ranges.some((range) => index >= range.start && index < range.end) ? character : " ",
          )
          .join("")
      : examinedNodes
          .map((node) => node.text ?? "")
          .filter((text) => text.length > 0)
          .join("\n");
  const examinedIds = new Set(examinedNodes.map((node) => node.nodeId));
  const examinedSourcePaths = new Set(examinedNodes.map((node) => node.sourcePath));
  const inScope = (item: {
    nodeId?: string | undefined;
    sourcePath?: string | undefined;
  }): boolean =>
    (item.nodeId !== undefined && examinedIds.has(item.nodeId)) ||
    (item.sourcePath !== undefined && examinedSourcePaths.has(item.sourcePath));
  const restrictedFormatting = {
    ...context.formatting,
    text: restrictedText,
    fullText: restrictedText,
    paragraphs: context.formatting.paragraphs.filter((paragraph) => inScope(paragraph)),
    tables: (context.formatting.tables ?? []).filter((table) => inScope(table)),
    sections: (context.formatting.sections ?? []).filter((section) => inScope(section)),
    headersFooters: (context.formatting.headersFooters ?? []).filter((item) => inScope(item)),
  };
  return {
    ...context,
    text: restrictedText,
    nodes: examinedNodes,
    formatting: restrictedFormatting,
  };
}

/** Whether a finding lands inside the nodes or source ranges this run examined. */
function findingWithinExaminedScope(
  finding: DeterministicFinding,
  examinedNodes: readonly DocumentNode[],
  allNodesExamined: boolean,
): boolean {
  if (allNodesExamined) return true;
  const examinedIds = new Set(examinedNodes.map((node) => node.nodeId));
  if (finding.nodeIds.length > 0) {
    return finding.nodeIds.some((nodeId) => examinedIds.has(nodeId));
  }
  const target = finding.target;
  if (target !== undefined && "nodeId" in target && target.nodeId !== undefined) {
    return examinedIds.has(target.nodeId);
  }
  if (finding.range.unit === "paragraph") {
    const hasParagraphMapping = examinedNodes.some(
      (node) => node.sourceRange?.paragraphIndex !== undefined,
    );
    if (!hasParagraphMapping) return true;
    const end = Math.max(finding.range.end, finding.range.start + 1);
    return examinedNodes.some((node) => {
      const index = node.sourceRange?.paragraphIndex;
      return index !== undefined && index >= finding.range.start && index < end;
    });
  }
  if (finding.range.unit === "character") {
    const ranges = examinedNodes.flatMap((node) => {
      const source = node.sourceRange;
      if (source?.startOffset === undefined || source.endOffset === undefined) return [];
      return [{ start: source.startOffset, end: source.endOffset }];
    });
    if (ranges.length === 0) return examinedNodes.length > 0;
    if (finding.range.start === finding.range.end) {
      return ranges.some(
        (range) => finding.range.start >= range.start && finding.range.start < range.end,
      );
    }
    return ranges.some(
      (range) => finding.range.start < range.end && finding.range.end > range.start,
    );
  }
  return true;
}

/**
 * Whether the run examined anything this rule's group applies to.
 *
 * Without the gate, a text rule would run over a document whose text
 * acquisition failed and report findings against text it could not read.
 * Degraded acquisition can still read the body text when the paragraph
 * collection is unavailable; text rules keep reporting on that text while
 * coverage stays incomplete and blocks apply.
 */
function ruleRuns(
  rule: DeterministicRule,
  coverage: DeterministicReviewReport["coverage"],
  text: string,
): boolean {
  if (GROUP_SCOPES[rule.group].some((scope) => coverage.examinedScopes.includes(scope))) {
    return true;
  }
  return (
    text.trim().length > 0 &&
    coverage.requestedScopes.includes("body") &&
    (rule.group === "language" || rule.group === "typography")
  );
}

/**
 * Keep only the findings the deterministic report may carry.
 *
 * The narrowing is a parse, not a cast: `asDeterministicFinding` re-validates
 * each finding, so a rule that somehow produced a semantic or consistency
 * finding has it dropped instead of typed into a report that says it cannot
 * carry one. A category no registered rule owns is dropped too, so the report
 * never carries a finding the registry audit cannot account for.
 */
function narrowAll(findings: readonly Finding[]): DeterministicFinding[] {
  return findings
    .map((finding) => asDeterministicFinding(finding))
    .filter(
      (finding): finding is DeterministicFinding =>
        finding !== null && ruleByCategory(finding.category) !== undefined,
    );
}

/**
 * Whether a finding lands in a node the governance policy excluded.
 *
 * Rules scan the document text and formatting snapshot without knowing which
 * paragraphs the policy protected, so this is the one place findings in a
 * quoted or captioned paragraph are suppressed. Matching by node id covers
 * structural and formatting findings; matching the source range covers text
 * findings, which carry character offsets rather than a node id.
 */
function findingTouchesProtectedSpan(
  finding: DeterministicFinding,
  protectedNodes: readonly DocumentNode[],
): boolean {
  if (protectedNodes.length === 0) return false;
  const protectedIds = new Set(protectedNodes.map((node) => node.nodeId));
  if (finding.nodeIds.some((nodeId) => protectedIds.has(nodeId))) return true;

  const target = finding.target;
  if (target !== undefined) {
    if ("nodeId" in target && target.nodeId !== undefined && protectedIds.has(target.nodeId)) {
      return true;
    }
    if (target.kind === "paragraph" || target.kind === "list") {
      const paragraphIndex = target.kind === "paragraph" ? target.index : target.paragraphIndex;
      if (protectedNodes.some((node) => node.sourceRange?.paragraphIndex === paragraphIndex)) {
        return true;
      }
    }
  }

  if (finding.range.unit === "paragraph") {
    return protectedNodes.some((node) => {
      const index = node.sourceRange?.paragraphIndex;
      if (index === undefined) return false;
      const end = Math.max(finding.range.end, finding.range.start + 1);
      return index >= finding.range.start && index < end;
    });
  }

  if (finding.range.unit === "character") {
    return protectedNodes.some((node) => {
      const range = node.sourceRange;
      if (range === undefined) return false;
      const { startOffset, endOffset } = range;
      if (startOffset === undefined || endOffset === undefined) return false;
      if (finding.range.start === finding.range.end) {
        return finding.range.start >= startOffset && finding.range.start < endOffset;
      }
      return finding.range.start < endOffset && finding.range.end > startOffset;
    });
  }

  return false;
}

function resolveExaminedNodeIds(
  nodes: readonly DocumentNode[],
  supplied: readonly string[] | undefined,
): string[] {
  if (supplied === undefined) {
    return [...new Set(nodes.map((node) => node.nodeId))];
  }
  // Ids the host no longer has are dropped rather than trusted, and duplicates
  // collapse so one node cannot count twice toward shortfall completeness.
  const present = new Set(nodes.map((node) => node.nodeId));
  return [...new Set(supplied.filter((nodeId) => present.has(nodeId)))];
}

function assertDeterministicProfile(profile: StyleProfile): void {
  if (profile.kind !== "deterministic") {
    throw new Error(
      `runDeterministicReview requires a deterministic profile; "${profile.kind}" belongs to Semantic Review`,
    );
  }
}

function buildReport(input: {
  profile: StyleProfile;
  policy: ResolvedPolicy;
  findings: DeterministicFinding[];
  coverage: ReturnType<typeof buildDeterministicCoverage>;
  context: DeterministicReviewOptions["context"];
  examinedNodeIds?: readonly string[];
  ruleContext?: DeterministicRuleContext;
}): DeterministicReviewReport {
  const protectedNodeIds = new Set(
    input.context.nodes.filter((node) => !node.includedInGovernance).map((node) => node.nodeId),
  );
  const identity = input.context.identity;
  return DeterministicReviewReportSchema.parse({
    reviewType: "deterministic",
    documentIdentity: {
      documentId: identity.documentId,
      documentVersion: identity.documentVersion,
      contentHash: identity.contentHash,
      structuralHash: identity.structuralHash,
    },
    profileId: input.profile.id,
    profileRevision: input.profile.revision,
    findings: input.findings,
    groups: groupFindings(input.findings, protectedNodeIds),
    variantGroups:
      input.ruleContext === undefined
        ? []
        : buildVariantReport(input.ruleContext, input.findings).variantGroups,
    coverage: input.coverage,
    summary: summarize(input.findings),
  });
}

/**
 * Re-exported so a caller needs one import rather than two.
 *
 * The type lives in `contracts.ts` because that is where the report is defined;
 * re-exporting it here is convenience, not a second definition. A caller that
 * imported it from here and from contracts would get the same type either way.
 */
export type { DeterministicReviewReport } from "./contracts";
