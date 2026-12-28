import { afterEach, describe, expect, it } from "vitest";
import { createStatefulWord, type EndConvention } from "../../helpers/statefulWord";
import { captureHostGlobals, restoreHostGlobals } from "../../helpers/wordHost";
import { isTargetSelectable, selectVerifiedRange } from "../../../src/word/verifiedRange";

const previous = captureHostGlobals();

function resolve(text: string, convention: EndConvention, start: number, end: number) {
  const host = createStatefulWord(text, convention);
  return {
    host,
    range: selectVerifiedRange(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      text,
      start,
      end,
    ),
  };
}

describe("selectVerifiedRange", () => {
  afterEach(() => restoreHostGlobals(previous));

  it.each(["exclusive", "inclusive"] as const)(
    "returns the range reading the planned span when end is %s",
    async (convention) => {
      const range = await resolve("The color is red.", convention, 4, 9).range;
      expect(range?.text).toBe("color");
    },
  );

  it("treats the spellings of a paragraph mark as equal, and nothing else", async () => {
    const host = createStatefulWord("a\rb", "exclusive");
    const resolved = await selectVerifiedRange(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      "a\nb",
      0,
      3,
    );
    expect(resolved).toBeDefined();
    const padded = await selectVerifiedRange(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      "a b",
      0,
      3,
    );
    expect(padded).toBeUndefined();
  });

  it("returns nothing when no reading selects the span", async () => {
    expect(await resolve("color", "never", 0, 5).range).toBeUndefined();
  });

  it("returns nothing for a span outside the text", async () => {
    expect(await resolve("abc", "exclusive", 1, 9).range).toBeUndefined();
  });

  it("falls back to the inclusive reading when the host rejects a bound", async () => {
    const host = createStatefulWord("color", "inclusive");
    host.context.sync.mockRejectedValueOnce(new Error("InvalidArgument"));
    const range = await selectVerifiedRange(
      host.context as unknown as Office.Context,
      host.body as unknown as Office.Body,
      "color",
      0,
      5,
    );
    expect(range?.text).toBe("color");
  });

  it("returns an insertion point once it knows no hidden mark comes before it", async () => {
    const { host, range } = resolve("ab", "never", 1, 1);
    expect(await range).toBeDefined();
    expect(host.context.sync).toHaveBeenCalledTimes(1);
  });
});

describe("isTargetSelectable", () => {
  afterEach(() => restoreHostGlobals(previous));

  it("reports whether a character target can be selected, and passes the rest", async () => {
    createStatefulWord("color", "never").install();
    expect(await isTargetSelectable({ start: 0, end: 5 })).toBe(false);
    expect(await isTargetSelectable({ start: 2, end: 2 })).toBe(true);
    expect(await isTargetSelectable({ start: 0, end: 1, unit: "paragraph" })).toBe(true);
  });
});
