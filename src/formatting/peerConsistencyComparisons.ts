/**
 * Peer comparison helpers for formatting peer consistency (Batch 28 / W3.9).
 * Pure over the formatting DTO; split from `peerConsistency.ts` for the
 * file-size cap.
 */
import type { Finding } from "../core/domain/Finding";
import type {
  FormattingParagraph,
  FormattingPropertyProvenance,
  FormattingSnapshot,
  TableSnapshot,
} from "./formattingSnapshot";
import {
  MIN_PEERS,
  PEER_CONSISTENCY_CATEGORIES,
  displayScalar,
  dominantForm,
  makePeerFinding,
  paragraphRange,
  paragraphTarget,
  scalarForm,
  tableRange,
  tableTarget,
  type FormattingPeerCapabilities,
  type PeerClass,
  type PeerMember,
  type ScalarValue,
} from "./peerConsistencyModel";

type ParagraphPropertyKey =
  | "alignment"
  | "spaceBefore"
  | "spaceAfter"
  | "lineSpacing"
  | "leftIndent"
  | "rightIndent"
  | "firstLineIndent"
  | "listLevel"
  | "fontName"
  | "fontSize"
  | "bold"
  | "italic"
  | "underline";

interface ParagraphPropertyDefinition {
  readonly key: ParagraphPropertyKey;
  readonly label: string;
  readonly provenanceGated: boolean;
}

const PARAGRAPH_PROPERTIES: readonly ParagraphPropertyDefinition[] = [
  { key: "alignment", label: "alignment", provenanceGated: true },
  { key: "spaceBefore", label: "space before", provenanceGated: true },
  { key: "spaceAfter", label: "space after", provenanceGated: true },
  { key: "lineSpacing", label: "line spacing", provenanceGated: true },
  { key: "leftIndent", label: "left indent", provenanceGated: false },
  { key: "rightIndent", label: "right indent", provenanceGated: false },
  { key: "firstLineIndent", label: "first-line indent", provenanceGated: false },
  { key: "listLevel", label: "list level", provenanceGated: true },
  { key: "fontName", label: "font", provenanceGated: true },
  { key: "fontSize", label: "font size", provenanceGated: true },
  { key: "bold", label: "bold", provenanceGated: true },
  { key: "italic", label: "italic", provenanceGated: true },
  { key: "underline", label: "underline", provenanceGated: true },
];

/** A cover is set out in its own way: its alignment and every property of its text. */
const COVER_PROPERTIES: ReadonlySet<ParagraphPropertyKey> = new Set([
  "alignment",
  "fontName",
  "fontSize",
  "bold",
  "italic",
  "underline",
]);

function readProperty(
  paragraph: FormattingParagraph,
  definition: ParagraphPropertyDefinition,
  capabilities: FormattingPeerCapabilities,
  anyOrigin: boolean,
): ScalarValue | null {
  if (capabilities.supportsParagraphFormat === false) return null;
  if (definition.key === "listLevel" && capabilities.supportsListLevel === false) return null;
  const raw = paragraph[definition.key];
  if (raw === null || raw === undefined) return null;
  if (definition.provenanceGated && !anyOrigin) {
    const provenance = paragraph.provenance as Partial<FormattingPropertyProvenance> | undefined;
    const origin = provenance?.[definition.key as keyof FormattingPropertyProvenance];
    if (origin !== "direct" && origin !== "style") return null;
  }
  return raw as ScalarValue;
}

export function compareParagraphProperties(
  peerClass: PeerClass,
  capabilities: FormattingPeerCapabilities,
  /** Compare captured values even where their origin could not be worked out. */
  anyOrigin = false,
  /** Where the body starts: a cover is set out its own way. */
  bodyStart = 0,
): Finding[] {
  if (peerClass.members.length < MIN_PEERS) return [];
  const findings: Finding[] = [];
  PARAGRAPH_PROPERTIES.forEach((definition) => {
    const members: PeerMember<FormattingParagraph>[] = peerClass.members.flatMap((paragraph) => {
      if (COVER_PROPERTIES.has(definition.key) && paragraph.index < bodyStart) return [];
      const value = readProperty(paragraph, definition, capabilities, anyOrigin);
      return value === null ? [] : [{ item: paragraph, value }];
    });
    const dominant = dominantForm(members);
    if (dominant === null) return;
    const dominantMember = members.find((member) => scalarForm(member.value) === dominant);
    if (dominantMember === undefined) return;
    members
      .filter((member) => scalarForm(member.value) !== dominant)
      .forEach((member) => {
        findings.push(
          makePeerFinding({
            category: PEER_CONSISTENCY_CATEGORIES[peerClass.kind],
            range: paragraphRange(member.item),
            target: paragraphTarget(member.item),
            message: `This paragraph's ${definition.label} is ${displayScalar(member.value)} but similar paragraphs use ${displayScalar(dominantMember.value)}.`,
            evidence: member.item.text ?? "",
            nodeIds: member.item.nodeId === undefined ? [] : [member.item.nodeId],
            profileSuffix: definition.key,
            expected: dominant,
            expectedValue: dominantMember.value,
            actualValue: member.value,
          }),
        );
      });
  });
  return findings;
}

/** "Appendix A" carries its own lettering, whatever the numbered sections use. */
const OWN_LETTERING = /^\s*(?:appendix|annex|schedule|exhibit)\s+(?:\d+|[A-Z]{1,2})\b/iu;

function headingNumberingForm(text: string): string {
  const trimmed = text.trim();
  if (/^\d+(?:\.\d+)+(?:\.)?\s+\S/u.test(trimmed)) return "1.1";
  if (/^\d+\.\s+\S/u.test(trimmed)) return "1.";
  if (/^[A-Z]\.\s+\S/u.test(trimmed)) return "A.";
  if (/^\([a-z]\)\s+\S/u.test(trimmed)) return "(a)";
  if (/^section\s+\d+\b/iu.test(trimmed)) return "Section 1";
  return "none";
}

/** "2.1" is [2, 1] and "C." is [3]; null for a heading with no number. */
function headingNumber(text: string): number[] | null {
  const form = headingNumberingForm(text);
  if (form === "none") return null;
  const [mark = ""] = /\d+(?:\.\d+)*|[A-Za-z](?=[.)])/u.exec(text.trim()) ?? [];
  if (/^[A-Za-z]$/u.test(mark)) return [mark.toLowerCase().charCodeAt(0) - 96];
  return mark.split(".").map(Number);
}

/** One step on: the next number at some depth, and any deeper ones starting again at 1. */
function follows(next: readonly number[], last: readonly number[]): boolean {
  return next.some(
    (part, depth) =>
      part === (last[depth] ?? 0) + 1 &&
      next.slice(0, depth).every((value, at) => value === last[at]) &&
      next.slice(depth + 1).every((value) => value === 1),
  );
}

/**
 * Where the numbers run in order, only the headings from the first to the last of them
 * are peers: a cover and end notes carry none.
 */
function numberedRun(headings: readonly FormattingParagraph[]): readonly FormattingParagraph[] {
  const numbers = headings.map(({ text = "" }) => headingNumber(text));
  const marked = numbers.flatMap((number, index) => (number === null ? [] : [{ number, index }]));
  const first = marked[0];
  const last = marked[marked.length - 1];
  if (first === undefined || last === undefined || marked.length < 2) return headings;
  const inOrder = marked.every(
    ({ number }, at) => at === 0 || follows(number, marked[at - 1]?.number ?? []),
  );
  return inOrder ? headings.slice(first.index, last.index + 1) : headings;
}

function numberingLabel(form: string): string {
  return form === "none" ? "no numbering" : `"${form}"`;
}

export function compareHeadingNumbering(peerClass: PeerClass): Finding[] {
  if (peerClass.kind !== "heading" || peerClass.members.length < MIN_PEERS) return [];
  const headings = peerClass.members.filter(({ text = "" }) => !OWN_LETTERING.test(text));
  const members: PeerMember<FormattingParagraph>[] = numberedRun(headings).map((paragraph) => ({
    item: paragraph,
    value: headingNumberingForm(paragraph.text ?? ""),
  }));
  const dominant = dominantForm(members);
  if (dominant === null) return [];
  const dominantMember = members.find((member) => scalarForm(member.value) === dominant);
  if (dominantMember === undefined) return [];
  return members
    .filter((member) => scalarForm(member.value) !== dominant)
    .map((member) =>
      makePeerFinding({
        category: PEER_CONSISTENCY_CATEGORIES.heading,
        range: paragraphRange(member.item),
        target: paragraphTarget(member.item),
        message: `This heading uses ${numberingLabel(scalarForm(member.value))} while the other headings at this level use ${numberingLabel(dominant)}.`,
        evidence: member.item.text ?? "",
        nodeIds: member.item.nodeId === undefined ? [] : [member.item.nodeId],
        profileSuffix: "headingNumbering",
        expected: dominant,
        expectedValue: dominantMember.value,
        actualValue: member.value,
      }),
    );
}

const CAPTION_NUMBER_RE =
  /^\s*(Figure|Fig\.|Fig|Table|Tbl\.|Tbl|Chart|Plate)(?=\s|\d)(?:\s*\d+[A-Za-z]?)?\s*([:.\u2014\u2013-])?/i;

interface CaptionForm {
  readonly label: string;
  readonly separator: string;
}

function captionFormOf(text: string): CaptionForm | null {
  const match = CAPTION_NUMBER_RE.exec(text);
  const label = match?.[1];
  if (label === undefined) return null;
  return { label, separator: match?.[2] ?? "none" };
}

export function compareCaptionForm(peerClass: PeerClass): Finding[] {
  if (peerClass.kind !== "caption" || peerClass.role === "caption") return [];
  if (peerClass.members.length < MIN_PEERS) return [];
  const findings: Finding[] = [];
  const captured = peerClass.members.flatMap((paragraph) => {
    const form = captionFormOf(paragraph.text ?? "");
    return form === null ? [] : [{ item: paragraph, form }];
  });
  const labelMembers: PeerMember<FormattingParagraph>[] = captured.map((entry) => ({
    item: entry.item,
    value: entry.form.label,
  }));
  const labelDominant = dominantForm(labelMembers);
  if (labelDominant !== null) {
    const labelDominantMember = labelMembers.find(
      (member) => scalarForm(member.value) === labelDominant,
    );
    if (labelDominantMember !== undefined) {
      labelMembers
        .filter((member) => scalarForm(member.value) !== labelDominant)
        .forEach((member) => {
          findings.push(
            makePeerFinding({
              category: PEER_CONSISTENCY_CATEGORIES.caption,
              range: paragraphRange(member.item),
              target: paragraphTarget(member.item),
              message: `This ${peerClass.role} caption's label uses ${displayScalar(member.value)} while the other ${peerClass.role} captions use ${displayScalar(labelDominant)}.`,
              evidence: member.item.text ?? "",
              nodeIds: member.item.nodeId === undefined ? [] : [member.item.nodeId],
              profileSuffix: "captionLabel",
              expected: labelDominant,
              expectedValue: labelDominantMember.value,
              actualValue: member.value,
            }),
          );
        });
    }
  }
  const separatorMembers: PeerMember<FormattingParagraph>[] = captured.map((entry) => ({
    item: entry.item,
    value: entry.form.separator,
  }));
  const separatorDominant = dominantForm(separatorMembers);
  if (separatorDominant !== null) {
    const separatorDominantMember = separatorMembers.find(
      (member) => scalarForm(member.value) === separatorDominant,
    );
    if (separatorDominantMember !== undefined) {
      separatorMembers
        .filter((member) => scalarForm(member.value) !== separatorDominant)
        .forEach((member) => {
          findings.push(
            makePeerFinding({
              category: PEER_CONSISTENCY_CATEGORIES.caption,
              range: paragraphRange(member.item),
              target: paragraphTarget(member.item),
              message: `This ${peerClass.role} caption's separator uses ${displayScalar(member.value)} while the other ${peerClass.role} captions use ${displayScalar(separatorDominant)}.`,
              evidence: member.item.text ?? "",
              nodeIds: member.item.nodeId === undefined ? [] : [member.item.nodeId],
              profileSuffix: "captionSeparator",
              expected: separatorDominant,
              expectedValue: separatorDominantMember.value,
              actualValue: member.value,
            }),
          );
        });
    }
  }
  return findings;
}

function hasTableMetadata(table: TableSnapshot): boolean {
  return (
    (typeof table.styleName === "string" && table.styleName.trim().length > 0) ||
    typeof table.headerRow === "boolean"
  );
}

function compareTableProperty(
  tables: readonly TableSnapshot[],
  valueOf: (table: TableSnapshot) => ScalarValue | null,
  profileSuffix: string,
  message: (actual: ScalarValue, expected: ScalarValue) => string,
): Finding[] {
  const members: PeerMember<TableSnapshot>[] = tables.flatMap((table) => {
    const value = valueOf(table);
    return value === null ? [] : [{ item: table, value }];
  });
  const dominant = dominantForm(members);
  if (dominant === null) return [];
  const dominantMember = members.find((member) => scalarForm(member.value) === dominant);
  if (dominantMember === undefined) return [];
  return members
    .filter((member) => scalarForm(member.value) !== dominant)
    .map((member) =>
      makePeerFinding({
        category: PEER_CONSISTENCY_CATEGORIES.table,
        range: tableRange(member.item),
        target: tableTarget(member.item),
        message: message(member.value, dominantMember.value),
        evidence: member.item.text ?? "",
        nodeIds: member.item.nodeId === undefined ? [] : [member.item.nodeId],
        profileSuffix,
        expected: dominant,
        expectedValue: dominantMember.value,
        actualValue: member.value,
      }),
    );
}

export function compareTables(snapshot: FormattingSnapshot): Finding[] {
  const tables = (snapshot.tables ?? []).filter(hasTableMetadata);
  if (tables.length < MIN_PEERS) return [];
  return [
    ...compareTableProperty(
      tables,
      (table) =>
        typeof table.styleName === "string" && table.styleName.trim().length > 0
          ? table.styleName.trim()
          : null,
      "tableStyle",
      (actual, expected) =>
        `This table's style is ${displayScalar(actual)} while the other tables use ${displayScalar(expected)}.`,
    ),
    ...compareTableProperty(
      tables,
      (table) => (typeof table.headerRow === "boolean" ? table.headerRow : null),
      "tableHeaderRow",
      (actual, expected) =>
        `This table's header-row setting is ${displayScalar(actual)} while the other tables use ${displayScalar(expected)}.`,
    ),
  ];
}
