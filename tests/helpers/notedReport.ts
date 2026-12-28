/**
 * An invented expert report with notes, for EN-6.
 *
 * `^` shows where the note's mark sits. Every paragraph is written for the test, so
 * these cases measure the rules and not how real reports are written.
 */
import type { DocumentNode } from "../../src/core/domain/DocumentSnapshot";
import type { DocumentNote, NoteKind } from "../../src/core/domain/DocumentNote";
import type { NoteType } from "../../src/rules/integrity/notes/noteTypes";
import { buildReport, captionLine, para, section, type Line } from "./numberedReport";

export interface NotedLine {
  readonly text: string;
  readonly note: string;
  readonly type?: NoteType;
  readonly kind?: NoteKind;
}

/** Six numbered sections, four figures, three tables and three appendices to refer to. */
function frame(): Line[] {
  const body = [1, 2, 3, 4, 5, 6].flatMap((n) => [
    section(`${n}`, `Topic ${n}`),
    ...[1, 2, 3, 4, 5].map((m) => para(`${n}.${m}`)),
  ]);
  const captions = [
    ...[1, 2, 3, 4].map((n) => captionLine(`Figure ${n}: Progress at window ${n}`)),
    ...[1, 2, 3].map((n) => captionLine(`Table ${n}: Costs for head ${n}`)),
  ];
  const appendices = ["A", "B", "C"].map((letter): Line => ({
    text: `Appendix ${letter}`,
    style: "Heading 1",
    type: "heading",
  }));
  return [...body, ...captions, ...appendices];
}

export function notedReport(lines: readonly NotedLine[]): {
  nodes: DocumentNode[];
  notes: DocumentNote[];
} {
  const before = frame();
  const { nodes } = buildReport([
    ...before,
    ...lines.map(({ text }): Line => ({ text: text.replace("^", ""), style: "Report Para" })),
  ]);
  const counts = { footnote: 0, endnote: 0 };
  const notes = lines.map(({ text, note, kind = "footnote" }, i): DocumentNote => {
    const index = counts[kind];
    counts[kind] += 1;
    const node = nodes[before.length + i];
    if (node === undefined) throw new Error("no paragraph for the note");
    return { kind, index, text: note, nodeId: node.nodeId, markAt: text.indexOf("^") };
  });
  return { nodes, notes };
}
