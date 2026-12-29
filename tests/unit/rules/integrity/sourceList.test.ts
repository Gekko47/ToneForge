/** Documents cited against the list of them (ST-18). */
import { describe, expect, it } from "vitest";
import { checkSources } from "../../../../src/rules/integrity/sourceList";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkSources(inventedNodes(lines)).findings.map(({ message }) => message);

const LIST = ["# Appendix B: Documents relied on", "| Exhibit | Document | Date"];

describe("cited but not listed", () => {
  it.each([
    [
      ["The slab was cast early (Exhibit RT-3). See Exhibit RT-1."],
      "Exhibit RT-3 is cited but is not in the list of documents.",
    ],
    [
      ["I rely on Exhibits RT-1 and RT-4."],
      "Exhibit RT-4 is cited but is not in the list of documents.",
    ],
    [["I rely on Exhibit RT-1 and on the letter dated 4 May 2021."], null],
  ])("%j", (text, message) => {
    const found = said(...text, ...LIST, "| RT-1 | Photographs | 8 June 2022");
    expect(found).toEqual(message === null ? [] : [message]);
  });

  it("matches documents without exhibits by kind and date", () => {
    expect(
      said(
        "The letter dated 4 May 2021 refused the claim. The letter dated 9 June 2021 repeated it.",
        "# Documents I have considered",
        "Letter from Acme to Penrose dated 4 May 2021",
      ),
    ).toEqual(["The letter of 9 June 2021 is cited but is not in the list of documents."]);
  });

  it("reports a source once, however often it is cited", () => {
    expect(
      said(
        "See Exhibit RT-3.",
        "Again, Exhibit RT-3. And Exhibit RT-1.",
        ...LIST,
        "| RT-1 | Photographs | 8 June 2022",
      ),
    ).toHaveLength(1);
  });
});

describe("listed but never cited", () => {
  it.each([
    [
      ["I rely on Exhibit RT-1."],
      ["RT-2, Laboratory report, is listed but is not cited in the report."],
    ],
    [["I rely on Exhibits RT-1 to RT-2."], []],
    [["I rely on Exhibit RT-1/4 and on RT-2."], []],
    [["I rely on Exhibit RT-1 and the report of 1 July 2022."], []],
  ])("%j", (text, messages) => {
    expect(
      said(
        ...text,
        ...LIST,
        "| RT-1 | Photographs | 8 June 2022",
        "| RT-2 | Laboratory report | 1 July 2022",
      ),
    ).toEqual(messages);
  });
});

describe("one source, two titles or dates", () => {
  it.each([
    [
      "The letter dated 5 May 2021 (Exhibit RT-1) says so.",
      "Exhibit RT-1 is dated 5 May 2021 here and 4 May 2021 in the list.",
    ],
    [
      "The invoice (Exhibit RT-1) says so.",
      "Exhibit RT-1 is called a invoice here and a letter in the list.",
    ],
    ["The letter dated 4 May 2021 (Exhibit RT-1) says so.", null],
    ["The record (Exhibit RT-1) says so.", null],
  ])("%s", (text, message) => {
    const found = said(text, ...LIST, "| RT-1 | Letter from Acme | 4 May 2021");
    expect(found).toEqual(message === null ? [] : [message.replace("a invoice", "an invoice")]);
  });

  it("needs no list when the document has a reference", () => {
    expect(
      said(
        "Invoice No. 1043 dated 4 May 2021 was paid.",
        "Invoice No. 1043 dated 14 May 2021 was late.",
      ),
    ).toEqual(["The invoice 1043 is dated 14 May 2021 here and 4 May 2021 elsewhere."]);
  });
});

it("counts books and cases as unread", () => {
  const check = checkSources(
    inventedNodes([
      "I rely on Exhibit RT-1 and on Smith and Jones (2014).",
      ...LIST,
      "| RT-1 | Photographs | 8 June 2022",
      "Smith and Jones (2014) Delay in Construction, London",
    ]),
  );
  expect(check).toMatchObject({ findings: [], hasList: true, compared: 1, unread: 2 });
});

it.each(Object.entries(FINISHED_REPORTS))(
  "finds nothing in the finished %s report",
  (_n, lines) => {
    expect(said(...lines)).toEqual([]);
  },
);

describe("coded references", () => {
  const CODED = [
    "# Appendix B: Documents relied on",
    "ZQ-L-033: Letter on the roof",
    "ZQ-L-034: Letter on access",
    "ZQ-L-044: Letter on keys",
  ];
  const BOTH = "I rely on letter ZQ-L-033 and on letter ZQ-L-034 (ZQ-L-044).";

  it("asks about a coded document that is not listed", () => {
    expect(said(`${BOTH} See also drawing KR-DR-9.`, ...CODED)).toEqual([
      expect.stringContaining("KR-DR-9 is cited but is not in the list"),
    ]);
  });

  it("asks about a listed code that is never cited", () => {
    expect(said("I rely on letter ZQ-L-033 and ZQ-L-034.", ...CODED)).toEqual([
      expect.stringContaining("ZQ-L-044"),
    ]);
  });

  it("reads a coded reference after the word Exhibit as one code", () => {
    expect(said(`${BOTH} See Exhibit ZQ-L-033.`, ...CODED)).toEqual([]);
  });

  it.each([
    "The pump P-101 was replaced.",
    "The check used specification BS 5400 and standard EN 1990.",
    "The panel (P-101) failed.",
    "The note reads “see drawing KR-DR-9”.",
  ])("stays quiet: %s", (text) => {
    expect(said(`${BOTH} ${text}`, ...CODED)).toEqual([]);
  });

  it("knows a code the list writes with spaces", () => {
    expect(said(`${BOTH} See drawing KR-DR-9.`, ...CODED, "KR DR 9: Drawing of the stair")).toEqual(
      [],
    );
  });

  it("does not read codes where the list has none", () => {
    expect(
      said(
        "See drawing KR-DR-9.",
        "# Documents I have considered",
        "Letter from Acme to Penrose dated 4 May 2021",
      ),
    ).not.toContainEqual(expect.stringContaining("KR-DR-9"));
  });
});

describe("one exhibit, two titles", () => {
  const LOG = ["# Appendix B: Documents relied on", "KR-4: Boiler service log"];

  it("asks where the text gives another title", () => {
    expect(said("In Exhibit KR-4, the roof survey report, it is noted.", ...LOG)).toEqual([
      expect.stringContaining("roof survey report"),
    ]);
  });

  it.each([
    "In Exhibit KR-4, the boiler log, it is noted.",
    "In Exhibit KR-4, the third page of which, it is noted.",
    "In Exhibit KR-4, the log kept by the caretaker, it is noted.",
    "As shown by Exhibit KR-4, the roof leaked badly, and was repaired.",
    "In Exhibit KR-4, the same document, it is noted.",
  ])("stays quiet: %s", (text) => {
    expect(said(text, ...LOG)).toEqual([]);
  });
});
