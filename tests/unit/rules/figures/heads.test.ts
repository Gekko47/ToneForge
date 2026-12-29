/** The same cost heads in two lists. */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkFigures(inventedNodes(lines), []).findings.map(({ message }) => message);

describe("two lists of cost heads", () => {
  it("asks about the one head that differs", () => {
    const found = said(
      "Paint: £200. Timber: £350. Skip hire: £90.",
      "The works come to paint £200, timber £350 and skip hire £140.",
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("£90");
    expect(found[0]).toContain("£140");
    expect(found[0]).toContain("skip hire");
  });

  it("gives both totals where they are stated, with one head to a paragraph", () => {
    const found = said(
      "Flour: £1,000.",
      "Ovens: £2,500.",
      "Rent: £900.",
      "Total: £4,400.",
      "# Summary",
      "Flour: £1,000.",
      "Ovens: £2,800.",
      "Rent: £900.",
      "Total: £4,700.",
    );
    expect(found.filter((message) => message.startsWith("“Ovens”"))).toHaveLength(1);
    expect(found[0]).toContain("£4,400");
    expect(found[0]).toContain("£4,700");
  });

  it.each([
    [
      "The Claimant claims paint £900, timber £800 and skip hire £700.",
      "I assess paint £200, timber £350 and skip hire £700.",
    ],
    [
      "The Claimant claims paint £200, timber £350 and skip hire £140.",
      "I assess paint £200, timber £350 and skip hire £90.",
    ],
    ["Paint: £200. Timber: £350. Skip hire: £90.", "Paint: £200. Glass: £80. Scaffold: £75."],
    ["Paint: £200. Timber: £350. Skip hire: £90.", "Paint: £200. Timber: £350. Skip hire: £90."],
    [
      "Option A: paint £200, timber £350 and skip hire £90.",
      "Option B: paint £200, timber £350 and skip hire £140.",
    ],
    ["Paint: £200. Timber: £350.", "Paint: £200. Timber: £400."],
    [
      "The budget letter says “paint £200, timber £350 and skip hire £90”.",
      "I allow paint £200, timber £350 and skip hire £140.",
    ],
  ])("leaves alone: %s | %s", (one, two) => {
    expect(said(one, two)).toEqual([]);
  });
});
