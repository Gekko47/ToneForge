/**
 * A marked-up document for a live measuring run.
 *
 * The folder of documents lives outside the repository. Each `*.json` file names
 * a text file beside it, says who approved sending it and to which provider, and
 * lists the differences two people agreed on before any run. Results never carry
 * the text: passages become paragraph numbers, and a document becomes a hash.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import type { ConsistencyDocument } from "../../src/analysis/consistency/contracts";
import { makeStructureFixture, type StructureFixture } from "../helpers/structureFixture";

const Text = z.string().trim().min(1);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const MarkedDocumentSchema = z
  .object({
    /** The text file beside this one. Headings start with `#`; blank lines divide paragraphs. */
    text: Text,
    /** "delay", "quantum", "technical" or another report type. */
    context: Text,
    synthetic: z.boolean(),
    benign: z.boolean(),
    annotators: z.array(Text).min(1),
    date: Day,
    /** Without this, or for any other provider, the document is not sent. */
    approval: z.object({ by: Text, date: Day, providers: z.array(Text).min(1) }).strict(),
    expected: z.array(
      z
        .object({
          engine: z.enum(["tone", "substance"]),
          /**
           * The tone quality, such as `T5`, or a Substance check, such as `noBasis`. A Substance
           * difference with none is a conflict, matched by its place alone.
           */
          category: Text.optional(),
          severity: z.enum(["informational", "low", "medium", "high"]),
          /** Exact words, each found once in the text: both sides for Substance. */
          passages: z.array(Text).min(1),
        })
        .strict()
        .refine((entry) => entry.engine === "substance" || entry.category !== undefined, {
          message: "A Tone difference needs its category, such as T5",
        }),
    ),
    intentionalVariation: z.array(z.object({ passage: Text, label: Text }).strict()).default([]),
  })
  .strict();

export type MarkedDocument = z.infer<typeof MarkedDocumentSchema>;

export interface PreparedDocument {
  readonly name: string;
  readonly hash: string;
  readonly marked: MarkedDocument;
  readonly characters: number;
  readonly substance: ConsistencyDocument;
  readonly tone: StructureFixture;
  /** The paragraphs, by number, that exact words or an offset fall in. */
  readonly locate: {
    readonly words: (words: string) => string;
    readonly substance: (start: number) => string;
    readonly tone: (start: number) => string;
  };
}

interface Block {
  readonly text: string;
  readonly level: number;
}

function blocksOf(text: string): Block[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter((block) => block.length > 0)
    .map((block) => {
      const heading = /^(#{1,6})\s+(.+)$/.exec(block);
      return heading === null
        ? { text: block, level: 0 }
        : { text: heading[2] ?? "", level: heading[1]?.length ?? 1 };
    });
}

/** The number of the block holding a range of the joined text. */
function locator(parts: readonly string[]): (start: number) => string {
  const ends: number[] = [];
  parts.forEach((part) => ends.push((ends.at(-1) ?? -2) + 2 + part.length));
  return (start) =>
    `p${
      Math.max(
        0,
        ends.findIndex((end) => start <= end),
      ) + 1
    }`;
}

export function prepareDocument(
  name: string,
  marked: MarkedDocument,
  text: string,
): PreparedDocument {
  const blocks = blocksOf(text);
  const markdown = blocks.map(({ text: body, level }) =>
    level === 0 ? body : `${"#".repeat(level)} ${body}`,
  );
  const inMarkdown = locator(markdown);
  const inPlain = locator(blocks.map((block) => block.text));
  const words = (passage: string): string => {
    const holding = blocks.flatMap((block, index) => (block.text.includes(passage) ? [index] : []));
    if (holding.length !== 1) {
      throw new Error(
        `${name}: a marked passage is in ${holding.length} paragraphs; quote enough of it to be found once`,
      );
    }
    return `p${(holding[0] ?? 0) + 1}`;
  };
  marked.expected.forEach((entry) => entry.passages.forEach(words));
  marked.intentionalVariation.forEach((entry) => words(entry.passage));
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
  return {
    name,
    hash,
    marked,
    characters: text.length,
    substance: {
      revision: hash,
      text: markdown.join("\n\n"),
      sections: blocks.filter((block) => block.level > 0).map((block) => block.text),
    },
    tone: makeStructureFixture(
      blocks.map((block, index) => ({
        nodeId: `n${index}`,
        type: block.level > 0 ? "heading" : "paragraph",
        text: block.text,
        ...(block.level > 0 ? { styleName: `Heading ${block.level}` } : {}),
      })),
    ),
    locate: { words, substance: inMarkdown, tone: inPlain },
  };
}

export interface DocumentSet {
  readonly documents: readonly PreparedDocument[];
  /** Files left out because sending them to this provider was not approved. */
  readonly refused: readonly string[];
}

export function loadSet(folder: string, provider: string): DocumentSet {
  const documents: PreparedDocument[] = [];
  const refused: string[] = [];
  readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .forEach((file) => {
      const marked = MarkedDocumentSchema.parse(
        JSON.parse(readFileSync(join(folder, file), "utf8")),
      );
      if (!marked.approval.providers.includes(provider)) {
        refused.push(file);
        return;
      }
      // A bare file name, so a mark-up file cannot point outside its folder.
      const text = readFileSync(join(folder, basename(marked.text)), "utf8");
      documents.push(prepareDocument(file, marked, text));
    });
  return { documents, refused };
}
