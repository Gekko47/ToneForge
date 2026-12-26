/** How the Style and figure checks do on wording they were not written against. */
import { describe, expect, it } from "vitest";
import { buildVariantReport } from "../../../src/analysis/deterministic/variantReport";
import { checkFigures } from "../../../src/rules/figures/checkFigures";
import { findAbbreviationFirstUse } from "../../../src/rules/integrity/abbreviationFirstUse";
import { checkSources } from "../../../src/rules/integrity/sourceList";
import { findUnfinishedText } from "../../../src/rules/integrity/unfinished";
import {
  HELD_BACK_CORRECT,
  HELD_BACK_SLIPS,
  SEEN_CORRECT,
  SEEN_SLIPS,
} from "../../fixtures/freshWording";
import { inventedContext, inventedNodes, tablesIn } from "../../helpers/invented";

function reported(lines: readonly string[]): string[] {
  const nodes = inventedNodes(lines);
  const tables = tablesIn(lines).map((rows) => ({ rows, headerRows: 1 }));
  return [
    ...[
      ...findUnfinishedText(nodes),
      ...findAbbreviationFirstUse(nodes, []),
      ...checkSources(nodes).findings,
      ...checkFigures(nodes, tables).findings,
    ].map(({ message }) => message),
    ...buildVariantReport(inventedContext(lines), [])
      .variantGroups.filter(({ status }) => status !== "consistent")
      .map(({ groupKey }) => groupKey),
  ];
}

describe.each([
  ["slips used to improve the checks", SEEN_SLIPS],
  ["correct wording used to improve the checks", SEEN_CORRECT],
  ["slips held back", HELD_BACK_SLIPS],
  ["correct wording held back", HELD_BACK_CORRECT],
])("%s", (_name, cases) => {
  it.each(cases)("reported %s: %j", (found, lines) => {
    expect({ reported: reported(lines).length > 0, by: reported(lines) }).toMatchObject({
      reported: found,
    });
  });
});
