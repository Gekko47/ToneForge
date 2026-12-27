/** The coarse sentence split the run, the preflight and the coverage all count with. */
import type { ConsistencyStatement } from "./contracts";

/** A Markdown heading marker, the same convention extraction batching reads. */
const HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*$/;

function splitStatementsWithSections(text: string): { text: string; section: string }[] {
  const result: { text: string; section: string }[] = [];
  let section = "";
  let buffer: string[] = [];
  const flush = (): void => {
    const joined = buffer.join("\n");
    buffer = [];
    joined
      .split(/(?<=[.!?]\p{Cc}*)\s+/u)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length > 0)
      .forEach((sentence) => result.push({ text: sentence, section }));
  };
  text.split(/\r?\n/).forEach((line) => {
    const heading = HEADING_PATTERN.exec(line);
    if (heading !== null) {
      flush();
      section = heading[2] ?? "";
      return;
    }
    buffer.push(line);
  });
  flush();
  return result;
}

/**
 * Split text into statements for the preflight count.
 *
 * Deliberately the same coarse sentence split the run uses, and the same
 * Markdown-heading section attribution: the preflight counts what the run will
 * segment, and a different splitter here would count a different document than
 * the one reviewed.
 */
export function previewStatements(text: string): string[] {
  return splitStatementsWithSections(text).map((entry) => entry.text);
}

/**
 * Segment the document into statements with stable ids and section identity.
 *
 * Section identity comes from the Markdown heading markers carried into the
 * text (see `ConsistencyDocument`), not from a guessed style name. Ids are
 * `s-<index>`: stable within a session, assigned after segmentation, and the
 * only statement-level identity the engine produces.
 */
export function segmentDocument(text: string): ConsistencyStatement[] {
  return splitStatementsWithSections(text).map((entry, index) => ({
    id: `s-${index}`,
    text: entry.text,
    section: entry.section,
    index,
  }));
}

/** How many statements a set of paragraphs holds, counted the same way. */
export function countStatements(paragraphs: readonly { readonly text: string }[]): number {
  return previewStatements(paragraphs.map(({ text }) => text).join("\n\n")).length;
}
