/**
 * G1 (Batch 48): both quotes must be verbatim in the document, whitespace
 * apart. A missing quote withholds the issue; a quote whose recorded place
 * does not hold it and which appears more than once is ambiguous.
 */
import type { ConsistencyIssue } from "../contracts";

export type EvidenceVerdict = "verified" | "ambiguous" | "missing";

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();

function checkQuote(
  document: string,
  squashed: string,
  quote: string,
  range: { readonly start: number; readonly end: number } | undefined,
): EvidenceVerdict {
  const wanted = squash(quote);
  if (wanted.length === 0) return "missing";
  const first = squashed.indexOf(wanted);
  if (first < 0) return "missing";
  if (range !== undefined && squash(document.slice(range.start, range.end)) === wanted) {
    return "verified";
  }
  return squashed.indexOf(wanted, first + 1) < 0 ? "verified" : "ambiguous";
}

export function evidenceGate(issue: ConsistencyIssue, document: string): EvidenceVerdict {
  const squashed = squash(document);
  const verdicts = [
    checkQuote(document, squashed, issue.evidence.left, issue.ranges?.left),
    checkQuote(document, squashed, issue.evidence.right, issue.ranges?.right),
  ];
  if (verdicts.includes("missing")) return "missing";
  return verdicts.includes("ambiguous") ? "ambiguous" : "verified";
}
