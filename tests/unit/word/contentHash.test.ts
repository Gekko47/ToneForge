import { afterEach, describe, expect, it, vi } from "vitest";
import { currentContentHash } from "../../../src/word/contentHash";
import { getStructuredSnapshot } from "../../../src/word/documentReader";

/** A body with a tracked deletion, so the raw and the accepted text differ. */
function installWord(raw: string, accepted: string): void {
  const body = {
    text: raw,
    load: () => undefined,
    getReviewedText: () => ({ value: accepted, load: () => undefined }),
    paragraphs: { load: () => undefined, items: [] },
  };
  const context = { document: { body }, sync: async () => undefined };
  vi.stubGlobal("Word", { run: (work: (host: unknown) => unknown) => work(context) });
}

afterEach(() => vi.unstubAllGlobals());

describe("currentContentHash", () => {
  it.each([
    ["Plain text.", "Plain text."],
    ["The valve was not inspected.", "The valve was inspected."],
  ])("is the hash a snapshot of the same document has: %s", async (raw, accepted) => {
    installWord(raw, accepted);
    expect(await currentContentHash()).toBe((await getStructuredSnapshot()).contentHash);
  });

  it("changes when the text does", async () => {
    installWord("One.", "One.");
    const before = await currentContentHash();
    installWord("Two.", "Two.");
    expect(await currentContentHash()).not.toBe(before);
  });
});
