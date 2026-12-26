/** Single and double quotations, in one paragraph or through several (ADR-0182). */
import { describe, expect, it } from "vitest";
import { readQuotations } from "../../../../src/shared/utils/quotations";

/** The quoted words in each paragraph. `#` marks a heading. */
function quoted(...texts: string[]): string[][] {
  const paragraphs = texts.map((text) => ({ text, alone: text.startsWith("#") }));
  return readQuotations(paragraphs).map(({ spans }, p) =>
    spans.map((span) => texts[p]!.slice(span.wordsStart, span.wordsEnd)),
  );
}

/** The same text with straight marks, which must read the same way. */
const straight = (text: string) =>
  text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

const both = (texts: string[], expected: string[][]) => {
  expect(quoted(...texts)).toEqual(expected);
  expect(quoted(...texts.map(straight))).toEqual(expected.map((words) => words.map(straight)));
};

describe("single quotation marks", () => {
  it.each([
    ["a phrase", "They said ‘it is fine’ today.", ["it is fine"]],
    ["punctuation inside", "‘Go home,’ she said. ‘Now.’", ["Go home,", "Now."]],
    ["an apostrophe inside", "He said ‘I don’t know’ twice.", ["I don’t know"]],
    [
      "a possessive plural inside",
      "He said ‘the dogs’ bowl is full’ twice.",
      ["the dogs’ bowl is full"],
    ],
    ["words ending in s", "The ‘notes’ are here.", ["notes"]],
    ["two of them", "The ‘notes’ and ‘books’ are here.", ["notes", "books"]],
    ["brackets", "It works (‘as sold’).", ["as sold"]],
    ["double marks inside", "‘She said “no” to me,’ he said.", ["She said “no” to me,"]],
    ["single marks inside double", "“She said ‘no’ to me,” he said.", ["She said ‘no’ to me,"]],
  ])("reads %s", (_name, text, words) => both([text], [words]));

  it.each([
    "It’s the dogs’ bowl and Ann’s.",
    "’Tis the season, in the ’90s, for rock ’n’ roll.",
    "It is 5’ 9” tall and 6’ wide.",
    "Goin’ home, thinkin’ of nothin’.",
    "An unclosed ‘mark.",
  ])("finds none in: %s", (text) => both([text], [[]]));

  it("reads a wrongly turned apostrophe as one", () => {
    expect(quoted("In the ‘90s and ‘tis the workers’ day.")).toEqual([[]]);
  });
});

describe.each([
  ["single", "‘", "’"],
  ["double", "“", "”"],
])("%s marks through several paragraphs", (_name, open, close) => {
  it("reads everything between the opening and the closing mark", () => {
    both(
      [`He wrote: ${open}First part.`, "Middle part.", "", `Last part.${close} Then he left.`],
      [["First part."], ["Middle part."], [], ["Last part."]],
    );
  });

  it("reads an opening mark repeated in each paragraph", () => {
    both(
      [`${open}First.`, `${open}Second.`, `${open}Third.${close}`, "Own words."],
      [["First."], ["Second."], ["Third."], []],
    );
  });

  it("reads a quotation that ends where another begins", () => {
    both(
      [`${open}One`, `two,${close} and ${open}three`, `four.${close}`],
      [["One"], ["two,", "three"], ["four."]],
    );
  });

  it("quotes nothing when the closing mark is missing", () => {
    both([`${open}First.`, "Second.", "Third."], [[], [], []]);
    both(
      [`A stray ${open}mark.`, "Own words.", `He said ${open}no${close} here.`],
      [[], [], ["no"]],
    );
  });

  it("ends at a heading", () => {
    both([`A stray ${open}mark.`, "# Part two", `Then a stray one.${close}`], [[], [], []]);
  });
});

describe("an apostrophe that may be a closing mark", () => {
  it("does not carry a closed quotation into later paragraphs", () => {
    both(
      ["The ‘notes’ are here.", "These are the workers’, not ours.", "Own words."],
      [["notes"], [], []],
    );
  });

  it("carries on when a later paragraph closes the quotation", () => {
    both(
      ["He wrote: ‘The dogs’ bowl is empty.", "Fill it.’ Then he left."],
      [["The dogs’ bowl is empty."], ["Fill it."]],
    );
  });
});

describe("the paragraphs a quotation joins", () => {
  it("names only those, so an edit is judged against them", () => {
    const read = readQuotations(["Own.", "“One", "two.”", "Own."].map((text) => ({ text })));
    expect(read.map(({ group, at }) => [group.length, at])).toEqual([
      [1, 0],
      [2, 0],
      [2, 1],
      [1, 0],
    ]);
  });
});
