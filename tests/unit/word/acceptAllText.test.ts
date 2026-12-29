/** The texts are what Word 16.0 served for these documents on 27 December 2026. */

import { describe, expect, it } from "vitest";
import {
  acceptAllText,
  deletedRuns,
  paragraphStarts,
  withOpeningDeletion,
} from "../../../src/word/acceptAllText";

const FIELD = '\u0013HYPERLINK "https://example.com/color"\u0001\u0014rumor page\u0015';

describe("acceptAllText", () => {
  it.each([
    ["a text box", "/Alpha anchor.\rNext.\r", "Alpha anchor.\rNext."],
    ["a link", `See the ${FIELD} for details.\rNext.\r`, "See the rumor page for details.\rNext."],
    ["a content control", "holds <vapor> now.\rNext.\r", "holds vapor now.\rNext."],
    ["a short content control", "Is <it> so?\rNext.\r", "Is it so?\rNext."],
    ["a picture", "Picture here:/ end.\rNext.\r", "Picture here: end.\rNext."],
    [
      "a contents list",
      '\u0013 TOC \\o "1-3" \u0014One\t\u0013 PAGEREF _Toc2 \\h \u0001\u00141\u0015\rTwo\t\u0013 PAGEREF _Toc3 \\h \u0001\u00142\u0015\r\u0015\rOne\rText.\r',
      "One\t1\rTwo\t2\r\rOne\rText.",
    ],
    [
      "a table with text after it",
      "Cell armor.\t\r\n\tLast cell.\r\n\rAfter the table.\r",
      "Cell armor.\t\t\t\tLast cell.\t\t\rAfter the table.",
    ],
  ])("reads the body's own words past %s", (_name, reviewed, raw) => {
    expect(acceptAllText(reviewed, raw)).toEqual({ text: raw, deleted: [] });
  });

  it("keeps the same characters when the author typed them", () => {
    const raw = "If a < b/c, or c > d, stop.\rNext.";
    expect(acceptAllText(`${raw}\r`, raw)?.text).toBe(raw);
    expect(acceptAllText(`/${raw}\r`, raw)?.text).toBe(raw);
  });

  it("leaves out tracked deletions beside every kind of mark", () => {
    const raw =
      "Alpha.\rSee the old rumor page now.\rBefore the savior word stays.\rGone.\rA cell.\t\t\rLast para.";
    const reviewed = `/Alpha.\rSee the ${FIELD} now.\rBefore the word stays.\rA cell.\r\n\rLast para.\r`;
    const read = acceptAllText(reviewed, raw);
    expect(read?.text).toBe(
      "Alpha.\rSee the rumor page now.\rBefore the word stays.\rA cell.\t\t\rLast para.",
    );
    expect(read?.deleted.map(({ start, end }) => raw.slice(start, end))).toEqual([
      "old ",
      "savior ",
      "Gone.\r",
    ]);
  });

  it("says a whole word was deleted, not letters of two", () => {
    const raw = "the savior stays";
    const run = acceptAllText("the stays\r", raw)?.deleted[0];
    expect(raw.slice(run?.start, run?.end).trim()).toBe("savior");
  });

  it("reads several changes made close together, up to the last full stop", () => {
    const raw =
      "The Contractorcontractor ran. EOT2 is late; extension of time (EOT)EOT 3 too. The construction programmeconstruction schedule.\rThe Contractor   submitted the notice, e.g.eg Sitesite diaries, toin order to act. See Clauseclause 4.2.";
    const reviewed =
      "The Contractor ran. EOT2 is late; extension of time (EOT) 3 too. The construction programme.\r</Th>e Contractor submitted the notice, e.g. Site diaries, to act. See Clause 4.2.\r";
    const read = acceptAllText(reviewed, raw);
    expect(read?.text).toBe(reviewed.replace(/[<>/]|\r$/g, ""));
    expect(read?.deleted.map(({ start, end }) => raw.slice(start, end))).toEqual([
      "contractor",
      "EOT",
      "construction schedule",
      "  ",
      "eg",
      "site",
      "in order to",
      "clause",
    ]);
  });

  it("reads a body whose every word is deleted as empty", () => {
    expect(acceptAllText("\r", "All gone.")?.text).toBe("");
    expect(acceptAllText("", "All gone.")?.text).toBe("");
  });

  it("refuses two texts that are not the same document", () => {
    expect(acceptAllText("The quick brown fox\r", "The slow brown fox")).toBeNull();
  });

  it("places a long document with a mark in every paragraph without delay", () => {
    const lines = Array.from({ length: 3_000 }, (_line, index) => `Paragraph ${index} has words`);
    const raw = lines.map((line) => `${line} old and new.`).join("\r");
    const reviewed = lines.map((line) => `/${line} and <new>.`).join("\r");
    const started = performance.now();
    expect(acceptAllText(reviewed, raw)?.deleted).toHaveLength(3_000);
    expect(performance.now() - started).toBeLessThan(1_500);
  });
});

describe("deletedRuns", () => {
  const rawText = 'He said "live" "live".';
  const views = { rawText, fullText: 'He said "live".', deleted: [{ start: 14, end: 21 }] };

  it("takes Word's word for which of two equal runs went", () => {
    expect(deletedRuns(views, [{ start: 8, end: 15 }])).toEqual([{ start: 8, end: 15 }]);
  });

  it("does not take a list that leaves other text behind", () => {
    expect(deletedRuns(views, [])).toEqual(views.deleted);
    expect(deletedRuns(views, [{ start: 8, end: 16 }])).toEqual(views.deleted);
  });
});

describe("paragraphStarts", () => {
  it("places paragraphs past the end of a table row", () => {
    const raw = "Cell armor.\t\t\t\tLast cell.\t\t\rAfter.\r\rEnd.";
    const texts = ["Cell armor.", "", "", "Last cell.", "", "After.", "", "End."];
    const starts = paragraphStarts(raw, texts);
    expect(starts[3]).toBe(raw.indexOf("Last"));
    expect(starts[5]).toBe(raw.indexOf("After"));
    expect(starts[7]).toBe(raw.indexOf("End"));
  });

  it("says when a paragraph is not where it should be", () => {
    expect(paragraphStarts("One.\rTwo.", ["One.", "Other."])).toEqual([0, null]);
  });
});

describe("withOpeningDeletion", () => {
  const added = (text: string, start: number) => ({
    type: "Added",
    text,
    start,
    end: start + text.length,
  });
  const deleted = (text: string, start: number) => ({ ...added(text, start), type: "Deleted" });
  const repaired = (reviewed: string, raw: string, revisions: ReturnType<typeof added>[]) =>
    withOpeningDeletion(acceptAllText(reviewed, raw)!, raw, revisions).text;

  // Each `reviewed` text is what Word 16.0.20625 served for the edit named.
  it("leaves out a deletion that follows inserted text at the start", () => {
    const raw = "ALPHAAlpha beta GAMMAgamma delta.\rTwo.";
    const read = withOpeningDeletion(
      acceptAllText("ALPHAAlpha beta GAMMA delta.\rTwo.\r", raw)!,
      raw,
      [added("ALPHA", 0), deleted("Alpha", 5), added("GAMMA", 16), deleted("gamma", 21)],
    );

    expect(read).toEqual({
      text: "ALPHA beta GAMMA delta.\rTwo.",
      deleted: [
        { start: 5, end: 10 },
        { start: 21, end: 26 },
      ],
    });
  });

  it("does so after an inserted paragraph, and for a deletion listed in pieces", () => {
    const raw = "New para.\rALPHAAlpha beta.";

    expect(
      repaired(`${raw}\r`, raw, [
        added("New para.\r", 0),
        added("ALPHA", 10),
        deleted("Al", 15),
        deleted("pha", 17),
      ]),
    ).toBe("New para.\rALPHA beta.");
  });

  it.each([
    ["nothing is listed as deleted", [added("New.", 0)]],
    ["the insertion is not at the start", [added("Old.", 4), deleted(" End", 8)]],
    ["kept text lies between the two", [added("New.", 0), deleted(" End", 8)]],
    ["the listed text is not at the listed place", [added("New.", 0), deleted("Odd.", 4)]],
  ])("changes nothing when %s", (_name, revisions) => {
    const raw = "New.Old. End";

    expect(repaired(`${raw}\r`, raw, revisions)).toBe(raw);
  });

  it("does not remove a second copy when the view already left the deletion out", () => {
    const raw = "the the the the cat";

    expect(repaired("the the the cat\r", raw, [added("the ", 0), deleted("the ", 4)])).toBe(
      "the the the cat",
    );
  });
});
