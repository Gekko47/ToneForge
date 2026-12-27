/** Word gives a footnote mark as a control character, often straight after a full stop. */
import { describe, expect, it } from "vitest";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import { findCapitalisationIssues } from "../../../src/rules/language";
import { readable } from "../../../src/taskpane/workspace/words";

describe("a sentence that ends in a footnote mark", () => {
  it("lets the next one open with a capital", () => {
    const findings = findCapitalisationIssues({
      text: "They met.\u0002 Committee members agreed.",
      rules: LanguageConventionProfileSchema.parse({
        capitalisation: { prohibitedCapitalised: ["committee"] },
      }),
    });
    expect(findings).toEqual([]);
  });

  it("is shown without the mark, which the pane cannot draw", () => {
    expect(readable("It took eleven weeks.\u0002\nThen it stopped.")).toBe(
      "It took eleven weeks.\nThen it stopped.",
    );
  });
});
