/** A cost table against the same heads in prose. */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes, tablesIn } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkFigures(
    inventedNodes(lines),
    tablesIn(lines).map((rows) => ({ rows, headerRows: 1 })),
  ).findings.map(({ message }) => message);

const table = (header: string) => [
  `| Item | ${header}`,
  "| Ladder hire | £4,000",
  "| Painting | £2,500",
  "| Clearing up | £1,900",
  "| Total | £8,400",
];
const PROSE = "I allow ladder hire, £4,000; painting, £2,500; and clearing up, £900.";

describe("a cost table and the same heads in prose", () => {
  it("asks about the one head that differs, on the prose amount", () => {
    const found = said("# Costs", ...table("Cost (£)"), PROSE);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("£900");
    expect(found[0]).toContain("£1,900");
  });

  it("asks wherever the table stands", () => {
    expect(said(PROSE, "# Schedule", ...table("Cost (£)"))).toHaveLength(1);
  });

  it("reads a semicolon list with commas against another list", () => {
    expect(
      said(
        "Ladder hire: £4,000. Painting: £2,500. Clearing up: £900.",
        "The works are ladder hire, £4,000; painting, £2,500; and clearing up, £1,900.",
      ),
    ).toHaveLength(1);
  });

  it.each([
    [table("Claimed (£)"), PROSE],
    [table("Budget (£)"), PROSE],
    [
      table("Cost (£)"),
      "The Claimant claims ladder hire, £4,000; painting, £2,500; and clearing up, £900.",
    ],
    [table("Cost (£)"), "I allow ladder hire, £4,000; painting, £2,500; and clearing up, £1,900."],
    [table("Cost (£)"), "I allow ladder hire, £4,100; painting, £2,500; and clearing up, £900."],
    [table("Cost (£)"), "On 3 May, £900 was paid for clearing up."],
    [
      table("Cost (£)"),
      "Ladder hire, £4,000, painting, £2,500, and clearing up, £900, were billed.",
    ],
  ])("leaves alone: %j | %s", (rows, prose) => {
    expect(said("# Costs", ...rows, prose)).toEqual([]);
  });

  it("does not compare two tables with each other", () => {
    const other = table("Cost (£)").map((row) =>
      row.replace("£1,900", "£950").replace("£8,400", "£7,450"),
    );
    expect(said("# Block A", ...table("Cost (£)"), "# Block B", ...other)).toEqual([]);
  });

  it("stays quiet where another money column agrees in full", () => {
    expect(
      said(
        "# Costs",
        "| Item | Net (£) | Gross (£)",
        "| Ladder hire | £4,000 | £4,000",
        "| Painting | £2,500 | £2,500",
        "| Clearing up | £900 | £1,900",
        PROSE,
      ),
    ).toEqual([]);
  });
});
