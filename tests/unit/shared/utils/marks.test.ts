import { describe, expect, it } from "vitest";
import {
  groupsThousands,
  insideAddress,
  isColumnSymbol,
  isSpaceGrouped,
  joinsWords,
  listsReferences,
  mayBeDate,
  unpairedMarks,
} from "../../../../src/shared/utils/marks";

const at = (text: string, part: string): [string, number, number] => [
  text,
  text.indexOf(part),
  text.indexOf(part) + part.length,
];

describe("isSpaceGrouped", () => {
  it.each(["It cost 12 500 euros.", "About 1 250 000 bricks.", "EUR 4 200 was paid."])(
    "reads one number in %s",
    (text) => {
      const number = /\d+(?: \d{3})+/u.exec(text)?.[0] ?? "";
      expect(isSpaceGrouped(...at(text, number))).toBe(true);
    },
  );
  it.each([
    ["Q4 2018 was wet.", "4 201"],
    ["Vol. 1 201 pages", "1 201"],
    ["Phase 2 300 units", "2 300"],
    ["Rows 600 900 follow", "600 900"],
    [`${"410 415 ".repeat(20)}`, "410 415"],
    ["as I said.”12 140. The wall", "12 140"],
  ])("reads two numbers in %s", (text, part) => {
    expect(isSpaceGrouped(...at(text, part))).toBe(false);
  });
});

describe("groupsThousands", () => {
  it.each([
    ["£1,250 was paid", ",", true],
    ["about 1.250.000 bricks", ".", true],
    ["about 12 500 bricks", " 5", true],
    ["In Q3 2019 it rained", " 2019", false],
  ])("%s", (text, mark, expected) => {
    expect(groupsThousands(text, text.indexOf(mark))).toBe(expected);
  });
});

describe("listsReferences", () => {
  it.each([
    ["see notes 62,63", true],
    ["opened in 2016,133 and", true],
    ["the quay.41,42 It", true],
    ["a depth of 62,5 metres", false],
  ])("%s", (text, expected) => {
    expect(listsReferences(text, text.indexOf(","))).toBe(expected);
  });
});

describe("mayBeDate", () => {
  it.each([
    ["on 3/4/2021 the", "3/4/2021", true],
    ["on 03.04.21 the", "03.04.21", true],
    ["see 3.3.94 above", "3.3.94", false],
    ["see 4.2.131 above", "4.2.131", false],
    ["https://example.org/3/4/2021/a.pdf", "3/4/2021", false],
    ["1/5/2020 1/6/2020 1/7/2020", "1/6/2020", false],
    ["part 1.3/4/2021", "3/4/2021", false],
    ["issue 7315/61-62", "7315/61-62", false],
  ])("%s", (text, part, expected) => {
    expect(mayBeDate(...at(text, part))).toBe(expected);
  });
});

describe("insideAddress", () => {
  it("reads web addresses and file names, and not a sentence", () => {
    expect(insideAddress("see www.example.org/a--b now", 20)).toBe(true);
    expect(insideAddress("see plan--v2.pdf now", 8)).toBe(true);
    expect(insideAddress("the wall--it fell", 8)).toBe(false);
  });
});

describe("joinsWords", () => {
  it.each([
    ["a cost–benefit test", true],
    ["a first–of–a–kind bridge", true],
    ["the wall–which fell–was new", false],
  ])("%s", (text, expected) => {
    const dash = text.indexOf("–");
    expect(joinsWords(text, dash, dash + 1)).toBe(expected);
  });
});

describe("isColumnSymbol", () => {
  it.each([
    ["1,200 $ 1,087 $ 90", "$ 1", true],
    ["$ 95% of it", "$ 9", true],
    ["He paid $ 500 for it", "$ 5", false],
  ])("%s", (text, part, expected) => {
    const symbol = text.indexOf(part);
    expect(isColumnSymbol(text, symbol + 1, symbol + 2)).toBe(expected);
  });
});

describe("unpairedMarks", () => {
  const brackets = ["(", ")"];
  const quotes = ["“", "”"];
  it.each([
    ["The roof (which leaked was old.", brackets, undefined, 1],
    ["a) the roof; b) the walls; c) the doors", brackets, undefined, 0],
    ["The roof (a tiled one) was old.", brackets, undefined, 0],
    ["He wrote “the wall fell.", quotes, "Then he left.", 1],
    ["“The wall fell.", quotes, "“Then the roof fell.”", 0],
    ['A 6" pipe', ['"'], undefined, 0],
  ])("%s", (line, marks, next, count) => {
    expect(unpairedMarks(line, marks, next).length).toBe(count);
  });
});
