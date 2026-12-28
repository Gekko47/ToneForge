/**
 * W3.11 internal reference integrity (Batch 31 / D7).
 *
 * Local, deterministic and profile-free: one pass over the rule context's
 * `examinedNodes` using module-scope regexes from `referencePatterns.ts`. Only
 * heading, caption and body paragraph nodes are classified; other node types
 * are excluded with a reason. Nodes without a usable `sourceRange` are counted
 * unsupported and never guessed. Quoted ranges (`quotationsByNode`), nodes
 * outside governance and references that name another document on either side
 * (`otherDocuments.ts`) are exempt. Missing targets are
 * always `possible_inconsistency` because numbering may be auto-generated;
 * quoted, protected, external and field-code/auto-numbered limits are recorded
 * in the exported coverage result. Findings are report-only and never
 * correctable.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { excludedFromConsistency, quotationsByNode } from "../protection";
import { parseNumberLabel } from "./numberLabels";
import { followsAnotherDocument, isExternalReference } from "./otherDocuments";
import {
  REFERENCE_WORD_RE,
  SUPPORTED_NODE_TYPES,
  extractTarget,
  overlaps,
  overlapsQuoted,
  parseReferenceLabel,
  parseReferenceRange,
  readAs,
  referenceWordInfo,
  sourceSpan,
  startsAppendix,
  typedParagraphNumber,
  type ReferenceLabel,
  type Span,
} from "./referencePatterns";
import {
  buildNotes,
  compareFindings,
  duplicateFindings,
  excludedReason,
  gapFindings,
  indexTargets,
  missingFindings,
  type AutomaticTargets,
  type InternalReferenceFinding,
  type InternalReferenceScanResult,
  type ReferenceRecord,
  type TargetRecord,
} from "./referenceFindings";

export {
  INTERNAL_REFERENCE_CATEGORY,
  INTERNAL_REFERENCE_CORRECTION_REASON,
  INTERNAL_REFERENCE_RULE_ID,
  type InternalReferenceCoverage,
  type InternalReferenceScanResult,
} from "./referenceFindings";

/** Scan examined nodes for internal reference integrity (pure, local). */
export function scanInternalReferences(
  examinedNodes: readonly DocumentNode[],
): InternalReferenceScanResult {
  const quotations = quotationsByNode(examinedNodes);
  const targets: TargetRecord[] = [];
  const references: ReferenceRecord[] = [];
  const automatic: AutomaticTargets = { labels: new Set(), highest: 0, typed: new Set() };
  let part = 0;
  const excluded = new Map<string, { nodeType: string; count: number; reason: string }>();
  let supportedNodes = 0;
  let exemptProtectedNodes = 0;
  let exemptQuotedOccurrences = 0;
  let exemptExternalReferences = 0;
  let missingSourceRangeNodes = 0;
  let autoNumberedTargetNodes = 0;
  let fieldNodes = 0;

  examinedNodes.forEach((node) => {
    const type = readAs(node);
    if (startsAppendix(node)) part += 1;
    if (!SUPPORTED_NODE_TYPES.has(node.type)) {
      const existing = excluded.get(node.type);
      if (existing === undefined) {
        excluded.set(node.type, {
          nodeType: node.type,
          count: 1,
          reason: excludedReason(node.type),
        });
      } else {
        existing.count += 1;
      }
      if (node.type === "field") fieldNodes += 1;
      return;
    }
    if (excludedFromConsistency(node)) {
      exemptProtectedNodes += 1;
      return;
    }
    const text = node.text ?? "";
    const span = sourceSpan(node);
    if (span === null) {
      missingSourceRangeNodes += 1;
      return;
    }
    supportedNodes += 1;
    const quotes = quotations.get(node)?.spans ?? [];
    let ownTargetSpan: Span | null = null;
    const shown = parseNumberLabel(node.numbering?.label ?? "");
    if (shown !== null) {
      automatic.labels.add(shown.display.toLowerCase());
      automatic.highest = Math.max(automatic.highest, Number.parseInt(shown.display, 10) || 0);
    }
    const typed = type === "heading" || type === "caption" ? null : typedParagraphNumber(text);
    if (typed !== null) automatic.typed.add(typed);
    if (type === "heading" || type === "caption") {
      const target = extractTarget(type, text);
      if (target === null) {
        if (text.trim().length > 0) autoNumberedTargetNodes += 1;
      } else {
        ownTargetSpan = { start: target.start, end: target.end };
        if (overlapsQuoted(quotes, target.start, target.end)) {
          exemptQuotedOccurrences += 1;
        } else {
          targets.push({
            ...target,
            part,
            nodeId: node.nodeId,
            documentStart: span.start + target.start,
            documentEnd: span.start + target.end,
          });
        }
      }
    }
    [...text.matchAll(REFERENCE_WORD_RE)].forEach((found) => {
      const wordStart = found.index;
      const rawWord = found[1];
      if (wordStart === undefined || rawWord === undefined) return;
      const info = referenceWordInfo(rawWord);
      const first = parseReferenceLabel(text, wordStart + found[0].length, info.targetKind);
      if (first === null) return;
      const range = parseReferenceRange(text, first, info.targetKind);
      const labels: readonly ReferenceLabel[] = range?.labels ?? [first.label];
      const end = range?.end ?? first.end;
      if (ownTargetSpan !== null && overlaps(ownTargetSpan, wordStart, end)) return;
      if (overlapsQuoted(quotes, wordStart, end)) {
        exemptQuotedOccurrences += 1;
        return;
      }
      const namesAnotherDocument = followsAnotherDocument(text, wordStart);
      if (namesAnotherDocument || isExternalReference(text, end)) {
        exemptExternalReferences += 1;
        return;
      }
      references.push({
        targetKind: info.targetKind,
        wordLabel: info.display,
        labels,
        nodeId: node.nodeId,
        documentStart: span.start + wordStart,
        documentEnd: span.start + end,
        evidence: text.slice(wordStart, end),
      });
    });
  });

  const index = indexTargets(targets);
  const findings = [
    ...duplicateFindings(index.duplicates),
    ...gapFindings(index.unique),
    ...missingFindings(references, index.byKind, automatic),
  ].sort(compareFindings);

  return {
    findings,
    coverage: {
      supportedNodes,
      exemptProtectedNodes,
      exemptQuotedOccurrences,
      exemptExternalReferences,
      typedTargets: index.sorted.length,
      references: references.length,
      unsupported: {
        missingSourceRangeNodes,
        autoNumberedTargetNodes,
        fieldNodes,
      },
      excluded: [...excluded.values()].sort((left, right) =>
        left.nodeType.localeCompare(right.nodeType),
      ),
      notes: buildNotes(index.byKind),
    },
  };
}

/** Rule entry point used by the deterministic registry. */
export function findInternalReferenceIssues(ruleContext: {
  readonly examinedNodes: readonly DocumentNode[];
}): InternalReferenceFinding[] {
  return [...scanInternalReferences(ruleContext.examinedNodes).findings];
}
