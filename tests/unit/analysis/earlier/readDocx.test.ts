// @vitest-environment jsdom
/** Reads a real zipped Word file made here, and refuses anything else in plain terms. */
import { describe, expect, it } from "vitest";
import { readDocx } from "../../../../src/analysis/earlier/readDocx";
import { p, t, word, zip } from "../../../helpers/wordFile";

describe("reading an earlier report", () => {
  it.each([true, false])(
    "reads headings, split words, tables and tabs (packed: %s)",
    async (packed) => {
      const body = [
        p(`<w:pPr><w:pStyle w:val="Titre1"/></w:pPr>${t("Opinion")}`),
        p(t("The delay was ") + t("42") + "<w:r><w:tab/></w:r>" + t("days.")),
        `<w:tbl><w:tr><w:tc>${p(t("Total"))}</w:tc><w:tc>${p(t("£900"))}</w:tc></w:tr></w:tbl>`,
        p(""),
      ].join("");
      expect(await readDocx(zip(word(body), packed))).toEqual({
        paragraphs: [
          { text: "Opinion", heading: true },
          { text: "The delay was 42 days.", heading: false },
          { text: "Total", heading: false },
          { text: "£900", heading: false },
        ],
      });
    },
  );

  it("reads tracked changes as if accepted, and no field codes", async () => {
    const body = p(
      `${t("It was ")}<w:del><w:r><w:delText>42</w:delText></w:r></w:del><w:ins>${t("57")}</w:ins>` +
        `<w:r><w:instrText> PAGEREF x </w:instrText></w:r>${t(" days.")}`,
    );
    expect(await readDocx(zip(word(body)))).toEqual({
      paragraphs: [{ text: "It was 57 days.", heading: false }],
    });
  });

  it("finds the main part where the file says it is", async () => {
    const { "word/document.xml": main, ...rest } = word(p(t("Text.")));
    const file = zip({
      ...rest,
      "_rels/.rels":
        '<Relationships xmlns="r"><Relationship Type="http://x/relationships/officeDocument" Target="/word/document2.xml"/></Relationships>',
      "word/document2.xml": main,
    });
    expect(await readDocx(file)).toMatchObject({ paragraphs: [{ text: "Text." }] });
  });

  it.each([
    [
      "a file that is not a zip",
      new TextEncoder().encode("Just some words, not a Word file.").buffer,
      "notWord",
    ],
    ["an empty file", new ArrayBuffer(0), "notWord"],
    ["a zip that is not a Word file", zip({ "a.txt": "hello" }), "notWord"],
    [
      "a file with a password",
      new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]).buffer,
      "locked",
    ],
    ["a report with no text", zip(word(p(""))), "empty"],
    ["damaged contents", zip({ ...word(""), "word/document.xml": "<w:document" }), "notWord"],
  ])("refuses %s", async (_name, file, failure) => {
    expect(await readDocx(file as ArrayBuffer)).toEqual({ failure });
  });

  it("stops unpacking a small file that opens into a very large one", async () => {
    const file = zip(word(p(t(" ".repeat(81 * 1024 * 1024)))));
    expect(file.byteLength).toBeLessThan(1024 * 1024);
    expect(await readDocx(file)).toEqual({ failure: "tooLarge" });
  });
});
