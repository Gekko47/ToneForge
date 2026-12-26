/** Reads the lines of an invented report as the pane reads a document, for local Tone. */
import { FormattingSnapshotSchema } from "../../src/formatting/formattingSnapshot";
import { DocumentSnapshotSchema } from "../../src/core/domain/DocumentSnapshot";
import { buildStructure } from "../../src/analysis/structure";
import {
  DEFAULT_LOCAL_TONE,
  reviewToneLocally,
  type LocalToneCheck,
  type LocalToneReport,
  type LocalToneSettings,
} from "../../src/analysis/tone/local/localTone";
import { inventedNodes } from "./invented";

export function inventedStructure(lines: readonly string[]) {
  const nodes = inventedNodes(lines).map((node, index) =>
    lines[index]?.startsWith("| ") === true ? { ...node, type: "tableCell" as const } : node,
  );
  const last = nodes[nodes.length - 1]?.sourceRange?.endOffset ?? 0;
  const text = nodes.map((node) => node.text ?? "").join("\n");
  if (text.length !== last) throw new Error("The invented text and its offsets disagree");
  const capturedAt = "2026-01-01T00:00:00.000Z";
  return buildStructure({
    snapshot: DocumentSnapshotSchema.parse({
      documentId: "invented",
      documentVersion: "1",
      versionToken: "1",
      contentHash: "h",
      structuralHash: "s",
      capturedAt,
      nodes,
      fullText: text,
    }),
    formatting: FormattingSnapshotSchema.parse({
      id: "invented",
      text,
      fullText: text,
      capturedAt,
    }),
    fullText: text,
    analysisStart: 0,
    analysisEnd: text.length,
  });
}

export const localTone = (
  lines: readonly string[],
  settings: Partial<LocalToneSettings> = {},
): LocalToneReport =>
  reviewToneLocally(inventedStructure(lines), { settings: { ...DEFAULT_LOCAL_TONE, ...settings } });

export interface ToneSlip {
  readonly check: LocalToneCheck;
  readonly found: boolean;
  readonly lines: readonly string[];
}

export const slip = (found: boolean, check: LocalToneCheck, ...lines: string[]): ToneSlip => ({
  check,
  found,
  lines,
});

/** Enough of a report for "elsewhere you introduce your opinions" to be true. */
export const REPORT: readonly string[] = [
  "# 1. Introduction",
  "I am a quantity surveyor with 20 years in practice. I am instructed by the Defendant.",
  "# 2. My approach",
  "In my view the measured mile is the right method here, because two bays were never disturbed.",
  "In my opinion the daywork sheets can be relied on. They were signed each evening by both sides.",
];
