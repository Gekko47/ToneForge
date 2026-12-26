import { describe, expect, it } from "vitest";
import { findAbbreviationFirstUse } from "../../../../src/rules/integrity/abbreviationFirstUse";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes } from "../../../helpers/invented";

const messages = (lines: readonly string[], known: readonly string[] = []): string[] =>
  findAbbreviationFirstUse(inventedNodes(lines), known).map(({ message }) => message);

describe("findAbbreviationFirstUse", () => {
  it("reports one that is never spelled out, once", () => {
    expect(messages(["The EOT was refused.", "A second EOT was granted. The EOT ran on."])).toEqual(
      ['"EOT" is never spelled out.'],
    );
  });

  it("reports one used before it is spelled out", () => {
    expect(
      messages(["The EOT was refused.", "An extension of time (EOT) was sought later."]),
    ).toEqual(['"EOT" is used here before it is spelled out.']);
  });

  it("reports full words used before their short form is introduced", () => {
    expect(
      messages([
        "An extension of time was sought.",
        "The extension of time was refused.",
        "A new extension of time (EOT) was sought. The EOT was granted.",
      ]),
    ).toEqual(['"extension of time" is used here before "EOT" is introduced for it.']);
  });

  it.each([
    [["An extension of time (EOT) was sought.", "The EOT was granted."]],
    [["An extension of time (“EOT”) was sought.", "The EOT was granted."]],
    [["An extension of time (the “EOT”) was sought.", "The EOTs were granted."]],
    [["The EOT (extension of time) was sought.", "The EOT was granted."]],
    [["EOT means extension of time.", "The EOT was granted."]],
    [["The EOT was granted.", "# Glossary", "EOT – extension of time"]],
    [["The EOT was granted.", "# Glossary", "| EOT | Extension of time"]],
    [["VAT was paid in the UK by the CEO."]],
    [["See JS-1, ACT-0142, BS 5950, and Drawing ABC 123."]],
    [["Part II and Chapter XIV apply."]],
    [["# THE EOT CLAIM", "ALL THE WORKS WERE LATE"]],
    [["The letter said “the EOT is refused”."]],
    [["Ruth Tamsin BENG CENG FISTRUCTE was appointed."]],
  ])("stays quiet for %j", (lines) => {
    expect(messages(lines)).toEqual([]);
  });

  it("leaves the author's exceptions alone", () => {
    expect(messages(["The EOT was refused."], ["eot"])).toEqual([]);
  });

  it.each(Object.entries(FINISHED_REPORTS))(
    "reports nothing in the finished %s report",
    (_n, r) => {
      expect(messages(r)).toEqual([]);
    },
  );
});
