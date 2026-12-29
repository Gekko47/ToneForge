/** Codes learnt from the list, and titles read on either side of an exhibit. */
import { describe, expect, it } from "vitest";
import { checkSources } from "../../../../src/rules/integrity/sourceList";
import { findUnfinishedText } from "../../../../src/rules/integrity/unfinished";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkSources(inventedNodes(lines)).findings.map(({ message }) => message);

const HEAD = "# Appendix B: Documents relied on";
const LISTS = [
  ["PV-N-010: Note on piles", "PV-N-011: Note on fenders", "PV-N-012: Note on cranes"],
  ["PV-N-010 Note on piles", "PV-N-011 Note on fenders", "PV-N-012 Note on cranes"],
  [
    "| Ref | Document",
    "| PV-N-010 | Note on piles",
    "| PV-N-011 | Note on fenders",
    "| PV-N-012 | Note on cranes",
  ],
];
const ALL = "I rely on note PV-N-010, PV-N-011 and PV-N-012.";
const unlisted = (lines: readonly string[]) => lines.filter((m) => m.includes("not in the list"));

describe("a code built like the listed ones", () => {
  it.each(LISTS.map((list) => [list]))("is a citation with no document word: %s", (list) => {
    const found = said(`${ALL} The fender moved, as PV-N-031 shows.`, HEAD, ...list);
    expect(unlisted(found)).toEqual([expect.stringContaining("PV-N-031")]);
  });

  it.each([
    "The valve (XR-204) was renewed.",
    "The plan shows room (PV-Q-7).",
    "The fender is type (PV-N-900) in the brochure.",
    "The quay was built to BS 6349.",
    "The mark CE-7 is stamped on it.",
  ])("is not read into: %s", (line) => {
    expect(unlisted(said(`${ALL} ${line}`, HEAD, ...(LISTS[0] ?? [])))).toEqual([]);
  });
});

describe("a title on either side of an exhibit", () => {
  const list = [HEAD, "HN-2: Fender survey report"];
  it.each([
    "The crane log (Exhibit HN-2) shows it.",
    "The crane log at Exhibit HN-2 shows it.",
    "Exhibit HN-2 is the crane log.",
    "Exhibit HN-2 (the crane log) shows it.",
  ])("asks about: %s", (line) => {
    expect(said(line, ...list)).toEqual([expect.stringContaining("crane log")]);
  });

  it.each([
    "The fender report (Exhibit HN-2) shows it.",
    "Exhibit HN-2 is the second page.",
    "The crane at Exhibit HN-2 shows it.",
  ])("leaves alone: %s", (line) => {
    expect(said(line, ...list)).toEqual([]);
  });

  it.each(["daily record", "site diary"])("takes a %s for a log", (title) => {
    expect(said(`The ${title} (Exhibit HN-2) shows it.`, HEAD, "HN-2: Crane log")).toEqual([]);
  });
});

it.each([
  "The level of the sill remains to be confirmed by the maker.",
  "The colour is to be confirmed by the supplier.",
])("a confirmation owed by another is not an open point: %s", (line) => {
  expect(findUnfinishedText(inventedNodes([line]))).toEqual([]);
});

it.each([
  "The date of the crane log (Exhibit HN-2) is unclear.",
  "The defect listed in the schedule (Exhibit HN-2) is real.",
])("does not take a title from inside another phrase: %s", (line) => {
  expect(said(line, HEAD, "HN-2: Fender survey report")).toEqual([]);
});
