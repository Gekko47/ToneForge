/** Two orders of one term, and hyphens generated from closed prefixes. */
import { describe, expect, it } from "vitest";
import { CAPITALISATION_SCANNER } from "../../../../src/rules/variants";
import { findCapitalisationVariantIssues } from "../../../../src/rules/variants/capitalisation";
import { SPELLING_SCANNER } from "../../../../src/rules/variants/spelling/findSpellingVariants";
import { inventedContext } from "../../../helpers/invented";

const messages = (...lines: string[]) =>
  findCapitalisationVariantIssues(inventedContext(lines), [CAPITALISATION_SCANNER]).map(
    ({ message }) => message,
  );
const order = (...lines: string[]) => messages(...lines).filter((m) => m.includes("one wording"));

describe("one term in two orders", () => {
  it("still asks where the capitals differ too", () => {
    const found = messages(
      "We saw the Audit Report and later the Audit Report.",
      "We also saw the audit report.",
      "The file holds a Report of Audit from June.",
    );
    expect(found.filter((m) => m.includes("one wording"))).toHaveLength(1);
    expect(found.filter((m) => m.includes("capitals"))).toHaveLength(1);
  });

  it("reads a term of two words", () => {
    expect(
      order(
        "We noted the Partial Possession Notice there.",
        "The file holds a Notice of Partial Possession from June.",
      ),
    ).toHaveLength(1);
  });

  it.each([
    ["We met the Dock Master in May.", "He is a Master of Dock in name."],
    ["We saw the Harbour Office in May.", "The sign says Office of Harbour there."],
  ])("asks only of a date or a document: %s", (one, two) => {
    expect(order(one, two)).toEqual([]);
  });
});

const forms = (...lines: string[]) => {
  const seen = new Map<string, Set<string>>();
  lines.forEach((line) =>
    SPELLING_SCANNER.scan(line, (group, form) =>
      seen.set(group, (seen.get(group) ?? new Set()).add(form)),
    ),
  );
  return [...seen.values()].filter((set) => set.size > 1).length;
};

describe("a prefix before a trade stem", () => {
  it.each(["prefabrication", "subfloor", "prefinished", "subbase", "refinishing"])(
    "pairs both spellings of %s",
    (word) => {
      const hyphenated = word.replace(/^(pre|post|re|de|sub|non)/u, "$1-");
      expect(forms(`The ${word} was late.`, `The ${hyphenated} was late.`)).toBe(1);
    },
  );

  it.each(["re-cover", "re-form", "re-sign", "re-creation"])("leaves %s alone", (word) => {
    expect(forms(`We saw ${word}.`, `We saw ${word.replace("-", "")}.`)).toBe(0);
  });
});
