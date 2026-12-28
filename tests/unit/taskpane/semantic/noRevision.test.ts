import { expect, it } from "vitest";
import { noRevisionTitle } from "@/taskpane/semantic/noRevision";
import type { SemanticReviewResult } from "@/analysis/semantic/contracts";

const result = (alignment: "aligned" | "material_deviation", spanMatch?: boolean) =>
  ({
    assessment: { observations: [{ alignment }] },
    ...(spanMatch === undefined ? {} : { spanMatch }),
  }) as unknown as SemanticReviewResult;

it("says nothing needs changing only when nothing differs", () => {
  expect(noRevisionTitle(result("aligned"))).toBe("Nothing to change");
  expect(noRevisionTitle(result("material_deviation"))).toBe("No rewording suggested");
});

it("says so when a suggestion was refused", () => {
  expect(noRevisionTitle(result("material_deviation", false))).toBe(
    "The suggestion could not be used",
  );
});
