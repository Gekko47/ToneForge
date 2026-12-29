import { describe, expect, it } from "vitest";
import { readForgivingly } from "../../../../../src/analysis/consistency/extraction/repairShape";
import {
  DateValueSchema,
  QuantumContextSchema,
} from "../../../../../src/analysis/consistency/contracts/claim";

const read = (coarse: unknown) => readForgivingly(DateValueSchema, { raw: "June 2027", coarse });

describe("a coarse flag answered in words", () => {
  it.each([
    ["month", true],
    ["year", true],
    ["true", true],
    ["day", false],
    ["false", false],
  ])("reads %s as %s", (answer, coarse) => {
    const result = read(answer);
    expect(result.success && result.data.coarse).toBe(coarse);
  });

  it("refuses a word that says nothing about coarseness", () => {
    expect(read("perhaps").success).toBe(false);
  });
});

describe("a figure answered as a value object", () => {
  const readAmount = (amount: unknown) => readForgivingly(QuantumContextSchema, { amount });

  it("takes the normalised figure", () => {
    const result = readAmount({ raw: "4.2 million pounds", normalized: "4200000" });
    expect(result.success && result.data.amount).toBe(4_200_000);
  });

  it("refuses an object with no plain figure", () => {
    expect(readAmount({ raw: "several million" }).success).toBe(false);
  });
});
