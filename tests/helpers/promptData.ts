/** Read back the document text a prompt carries, the way a model would. */
export function promptData(prompt: string): unknown {
  const block = /^DATA\n(.*)\nEND DATA$/m.exec(prompt)?.[1];
  if (block === undefined) throw new Error("the prompt carries no document data");
  return JSON.parse(block);
}

export interface SentSection {
  section: string;
  continued?: boolean;
  path: string[];
  paragraphs: { paragraphId: string; text: string }[];
}

/** The section one extraction prompt carries. */
export const sentSection = (prompt: string): SentSection => promptData(prompt) as SentSection;
