import { afterEach, describe, expect, it } from "vitest";
import { createMarkedWord } from "../../helpers/markedWord";
import { captureHostGlobals, restoreHostGlobals } from "../../helpers/wordHost";
import { textSpan, toHostSpan } from "../../../src/word/hostPositions";
import { selectVerifiedRange } from "../../../src/word/verifiedRange";
import { readBodyTextViews } from "../../../src/word/documentReader";

const CODE = `HYPERLINK "https://example.com/${"long/".repeat(30)}"`;
const SOURCE = `/He said "one" first.\rSee the \u0013${CODE}\u0001\u0014rumor page\u0015 for "two".\rThe <vapor> held "three".\rLast "four".\r`;
const previous = captureHostGlobals();

function select(needle: string, purpose: "show" | "change", occurrence = 0) {
  const host = createMarkedWord(SOURCE);
  let start = -1;
  for (const _turn of Array.from({ length: occurrence + 1 })) {
    start = host.bodyText.indexOf(needle, start + 1);
  }
  const range = selectVerifiedRange(
    host.context as unknown as Office.Context,
    host.body as unknown as Office.Body,
    host.bodyText,
    start,
    start + needle.length,
    purpose,
  );
  return { host, start, range };
}

describe("selecting text in a document with hidden marks", () => {
  afterEach(() => restoreHostGlobals(previous));

  it.each(["He said", "rumor", "rumor page", "for", "vapor", '"three"', "Last"])(
    "selects %s exactly, with no mark inside",
    async (needle) => {
      const range = await select(needle, "change").range;
      expect(range?.text).toBe(needle);
      const { start = 0, end = 0 } = range as unknown as { start?: number; end?: number };
      expect(SOURCE.slice(start, end)).toBe(needle);
    },
  );

  it("selects the quotation mark asked for, not an earlier one", async () => {
    const range = await select('"', "change", 6).range;
    expect((range as unknown as { start: number }).start).toBe(SOURCE.indexOf('"four'));
  });

  it("shows a span across a link's edge but does not offer it for change", async () => {
    expect((await select("the rumor", "show").range)?.text).toBe("the rumor");
    expect(await select("the rumor", "change").range).toBeUndefined();
    expect(await select("The vapor held", "change").range).toBeUndefined();
  });

  it("puts an insertion point where the text says, not where the count says", async () => {
    const host = createMarkedWord(SOURCE);
    const at = host.bodyText.indexOf("Last");
    const range = await selectVerifiedRange(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      host.bodyText,
      at,
      at,
    );
    expect((range as unknown as { start: number }).start).toBe(SOURCE.indexOf("Last"));
  });

  it("turns a place in the text into Word's count and back", async () => {
    const host = createMarkedWord(SOURCE);
    host.install();
    const start = host.bodyText.indexOf("vapor");
    const span = { start, end: start + 5 };
    const word = await toHostSpan(span);
    expect(SOURCE.slice(word?.start, word?.end)).toBe("vapor");
    const back = await textSpan(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      host.bodyText,
      word!,
    );
    expect(back).toEqual(span);
  });

  it("reads the body's own words and nothing hidden", async () => {
    const host = createMarkedWord(SOURCE);
    const views = await readBodyTextViews(host.context as unknown as Office.Context);
    expect(views).toMatchObject({ fullText: host.bodyText, reviewed: true, deleted: [] });
  });
});
