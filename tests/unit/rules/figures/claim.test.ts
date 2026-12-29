/** One party's amounts under different heads of claim. */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkFigures(inventedNodes(lines), []).findings.map(({ message }) => message);

describe("a party's amounts by section", () => {
  it("is compared inside one section", () => {
    expect(said("# Roof repairs", "Penrose claims £900.", "Penrose claims £950.")).toHaveLength(1);
  });

  it("leaves two heads of claim alone", () => {
    expect(
      said("# Roof repairs", "Penrose claims £900.", "# Loss of rent", "Penrose claims £300."),
    ).toEqual([]);
  });

  it.each(["Summary", "Conclusion"])("compares the %s with the one body value", (heading) => {
    expect(
      said(`# ${heading}`, "Penrose claims £950.", "# Roof repairs", "Penrose claims £900."),
    ).toHaveLength(1);
  });

  it("does not guess which head a summary restates", () => {
    expect(
      said(
        "# Roof repairs",
        "Penrose claims £900.",
        "# Loss of rent",
        "Penrose claims £300.",
        "# Summary",
        "Penrose claims £1,200.",
      ),
    ).toEqual([]);
  });

  it("still compares your own valuation across sections", () => {
    expect(
      said("# Roof", "I value the claim at £900.", "# Rent", "I value the claim at £950."),
    ).toHaveLength(1);
  });
});
