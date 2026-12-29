/**
 * Formatting peer consistency (Batch 28 / R:B2.9).
 *
 * Groups captured paragraphs into peer classes (style name plus list level,
 * headings additionally by level and captions by role) and compares only values
 * the snapshot actually captured with known direct/style provenance. A peer
 * class needs at least three members, a strict plurality decides the majority
 * and a tie reports nothing. Tables are compared only as table-level peers when
 * their style or header-row metadata is present.
 *
 * Inline emphasis, cross-reference and footnote/endnote formatting are
 * excluded: `no run-level or note scope in the snapshot`. A paragraph the
 * existing `formatting/direct` rule reports on is skipped so this rule never
 * duplicates that finding on the same range; where that rule does not run (no
 * style profile) the caller keeps it in. No profile field is read.
 */
import type { Finding } from "../core/domain/Finding";
import type { FormattingParagraph, FormattingSnapshot } from "./formattingSnapshot";
import {
  compareCaptionForm,
  compareHeadingNumbering,
  compareParagraphProperties,
  compareTables,
} from "./peerConsistencyComparisons";
import type { CaptionRole, FormattingPeerCapabilities, PeerClass } from "./peerConsistencyModel";

export { PEER_CONSISTENCY_CATEGORIES, PEER_EXCLUDED_REASON } from "./peerConsistencyModel";
export type { FormattingPeerCapabilities, PeerConsistencyKind } from "./peerConsistencyModel";

export interface FormattingPeerCheckOptions {
  readonly snapshot: FormattingSnapshot;
  readonly capabilities?: FormattingPeerCapabilities;
  /** True when `formatting/direct` will not run, so nothing else would report these. */
  readonly includeDirectOverrides?: boolean;
}

const RULE_ID = "formatting/peerConsistency";
const HEADING_RE = /^heading\s*([1-9])$/i;
const CAPTION_LABEL_RE = /^\s*(Figure|Fig\.|Fig|Table|Tbl\.|Tbl|Chart|Plate)(?=\s|\d)/i;

function styleLower(paragraph: FormattingParagraph): string {
  const value = (paragraph.styleName ?? "").trim().toLowerCase();
  return value.length === 0 ? "(unnamed)" : value;
}

function headingLevelOf(paragraph: FormattingParagraph): number | null {
  const match = HEADING_RE.exec((paragraph.styleName ?? "").trim());
  return match === null ? null : Number.parseInt(match[1] ?? "0", 10);
}

function captionLabel(text: string): string | null {
  return CAPTION_LABEL_RE.exec(text)?.[1] ?? null;
}

function captionRoleOf(paragraph: FormattingParagraph): CaptionRole {
  if (styleLower(paragraph) !== "caption") return "caption";
  const label = captionLabel(paragraph.text ?? "");
  if (label === null) return "caption";
  const lower = label.toLowerCase();
  if (lower.startsWith("fig")) return "figure";
  if (lower.startsWith("tab") || lower.startsWith("tbl")) return "table";
  if (lower.startsWith("chart")) return "chart";
  return "plate";
}

function listLevelKey(paragraph: FormattingParagraph): string {
  return typeof paragraph.listLevel === "number" ? String(paragraph.listLevel) : "none";
}

function peerClassOf(paragraph: FormattingParagraph): PeerClass {
  const style = styleLower(paragraph);
  const list = listLevelKey(paragraph);
  const level = headingLevelOf(paragraph);
  if (level !== null) {
    return {
      kind: "heading",
      key: `heading:${level}:${style}:${list}`,
      role: "caption",
      members: [],
    };
  }
  if (style === "caption") {
    const role = captionRoleOf(paragraph);
    return { kind: "caption", key: `caption:${role}:${style}:${list}`, role, members: [] };
  }
  return { kind: "paragraph", key: `paragraph:${style}:${list}`, role: "caption", members: [] };
}

function hasDirectFontOverride(paragraph: FormattingParagraph): boolean {
  const provenance = paragraph.provenance;
  if (provenance === undefined) return false;
  return (
    provenance.fontName === "direct" ||
    provenance.fontSize === "direct" ||
    provenance.fontColor === "direct"
  );
}

function reportedByDirectRule(
  snapshot: FormattingSnapshot,
  paragraph: FormattingParagraph,
): boolean {
  return (
    snapshot.coverage?.directFormattingProvenance !== "unsupported" &&
    hasDirectFontOverride(paragraph)
  );
}

/**
 * Compare captured formatting values inside each peer class. Pure over the
 * formatting DTO: no profile, no host, no Word access.
 */
export function findFormattingPeerIssues(options: FormattingPeerCheckOptions): Finding[] {
  const { snapshot, capabilities = {} } = options;
  const paragraphs = snapshot.paragraphs ?? [];
  if (capabilities.supportsStyles === false) return [];
  const peerClasses = new Map<string, PeerClass>();
  paragraphs.forEach((paragraph) => {
    if (options.includeDirectOverrides !== true && reportedByDirectRule(snapshot, paragraph)) {
      return;
    }
    const descriptor = peerClassOf(paragraph);
    const existing = peerClasses.get(descriptor.key);
    if (existing === undefined)
      peerClasses.set(descriptor.key, { ...descriptor, members: [paragraph] });
    else existing.members.push(paragraph);
  });
  const bodyStart = paragraphs.find((paragraph) => headingLevelOf(paragraph) !== null)?.index;
  const findings: Finding[] = [];
  peerClasses.forEach((peerClass) => {
    findings.push(
      ...compareParagraphProperties(
        peerClass,
        capabilities,
        options.includeDirectOverrides,
        bodyStart,
      ),
      ...compareHeadingNumbering(peerClass),
      ...compareCaptionForm(peerClass),
    );
  });
  findings.push(...compareTables(snapshot));
  return findings.sort(
    (left, right) =>
      left.range.start - right.range.start ||
      left.range.end - right.range.end ||
      left.message.localeCompare(right.message),
  );
}

export { RULE_ID as FORMATTING_PEER_RULE_ID };
