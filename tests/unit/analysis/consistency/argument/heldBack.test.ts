/**
 * Fresh wording for the argument checks.
 *
 * The judge knows the truth, so this measures only which sentences the code puts forward
 * and what it makes of the answers. `npm run measure:live -- --set
 * tests/fixtures/live/argument` measures a real model on the same reports.
 */
import { describe, expect, it } from "vitest";
import type { Relation } from "../../../../../src/analysis/consistency/argument/relations";
import { ARGUMENT_TRUTH } from "../../../../fixtures/argumentTruth";
import { argumentOf, type TruePair } from "../../../../helpers/judgedArgument";
import { loadSet } from "../../../../live/markedDocument";

const RELATION_OF: Readonly<Record<string, Relation>> = {
  denial: "denies",
  strength: "same",
  assumptionChanged: "changes",
  method: "method",
};
const { documents } = loadSet("tests/fixtures/live/argument", "openrouter");

async function measured(name: string) {
  const document = documents.find((entry) => entry.name === `${name}.json`);
  if (document === undefined) throw new Error(`No report called ${name}`);
  const { expected } = document.marked;
  const marked = expected.flatMap(({ category = "", passages: [a = "", b = ""] }): TruePair[] => {
    const relation = RELATION_OF[category];
    if (relation === undefined) return [];
    // Marked as the summary first, then the passage that shows more doubt.
    return relation === "same"
      ? [
          [relation, a, b],
          ["lessSure", a, b],
        ]
      : [[relation, a, b]];
  });
  const lines = document.substance.text.split("\n\n");
  const { report } = await argumentOf(lines, [...ARGUMENT_TRUTH, ...marked]);
  const keyOf = (check: string, words: readonly string[]): string =>
    `${check}: ${words
      .map((text) => text.replace(/^\d+\. /, ""))
      .sort()
      .join(" | ")}`;
  const found = new Set(
    report.findings.map(({ check, places }) =>
      keyOf(
        check,
        places.filter(({ compared }) => compared !== true).map(({ text }) => text),
      ),
    ),
  );
  const truth = expected.map(({ category = "", passages }) => keyOf(category, passages));
  return {
    missed: truth.filter((key) => !found.has(key)),
    wrong: [...found].filter((key) => !truth.includes(key)),
  };
}

/** The second set was run once, on 26 December 2026, after the first had been used to improve the checks. */
const SECOND_SET_MISSES: Readonly<Record<string, readonly string[]>> = {
  "second-delay": ["method: I chose", "programme: The baseline"],
  "second-denials": ["denial: The cook departed"],
  "second-disputed": [
    "versions: The architect wrote",
    "versions: The café manager",
    "versions: The pilot reports",
  ],
  "second-firmness": ["strength: I am only moderately"],
  "second-reasons": ["noBasis: It seems", "noBasis: The failure", "noBasis: To my mind"],
};

describe("fresh wording", () => {
  it.each(documents.map(({ name }) => name.replace(".json", "")))("%s", async (name) => {
    const { missed, wrong } = await measured(name);
    const known = SECOND_SET_MISSES[name] ?? [];
    expect(wrong).toEqual([]);
    expect([...missed].sort().map((key, index) => key.startsWith(known[index] ?? "\0"))).toEqual(
      known.map(() => true),
    );
  });
});
