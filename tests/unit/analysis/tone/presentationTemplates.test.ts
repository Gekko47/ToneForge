import { describe, expect, it } from "vitest";
import {
  TONE_DIMENSION_IDS,
  TONE_DIMENSIONS,
} from "../../../../src/analysis/tone/contracts/dimensions";
import { ToneIssuePresentationSchema } from "../../../../src/analysis/tone/contracts/issue";
import {
  DIMENSION_NAMES,
  SUBCATEGORY_NAMES,
} from "../../../../src/analysis/tone/presentation/labels";
import {
  templatePresentation,
  type TemplateInput,
} from "../../../../src/analysis/tone/presentation/templates";
import { isSafeWording } from "../../../../src/analysis/tone/presentation/validate";

const input: TemplateInput = {
  dimension: "T5",
  field: "assertionStyle.strength",
  direction: "more",
  observed: "categorical",
  expected: "qualified",
  comparedWith: "document",
  section: "Executive Summary",
  documentLevel: false,
};

describe("tone wording", () => {
  it("names every dimension and subcategory", () => {
    TONE_DIMENSIONS.forEach((dimension) => {
      expect(DIMENSION_NAMES[dimension.id]).toBeTruthy();
      dimension.subcategories.forEach((subcategory) => {
        expect(SUBCATEGORY_NAMES[subcategory], subcategory).toBeTruthy();
      });
    });
  });

  it("renders every dimension safely in both directions and scopes", () => {
    TONE_DIMENSION_IDS.forEach((dimension) => {
      [true, false].forEach((documentLevel) => {
        const view = templatePresentation({
          ...input,
          dimension,
          direction: "differs",
          documentLevel,
        });
        ToneIssuePresentationSchema.parse(view);
        const all = [view.headline, view.description, view.whyItMatters, ...view.reviewPrompts];
        all.forEach((text) => expect(text).not.toMatch(/\{|\}/));
        expect(isSafeWording(view.headline, 120), view.headline).toBe(true);
        view.reviewPrompts.forEach((prompt) => expect(isSafeWording(prompt, 160)).toBe(true));
      });
    });
  });

  it("keeps document text out of the headline", () => {
    expect(templatePresentation(input).headline).toBe(
      "This passage states things more firmly than the rest of the document.",
    );
    expect(templatePresentation({ ...input, documentLevel: true }).headline).toBe(
      "Several passages state things more firmly than the rest of the document.",
    );
  });

  it("rejects markup, replacements, jargon and long sentences", () => {
    [
      "Use 'may' instead.",
      "Change this to “might”.",
      "The T5 value differs.",
      "This baseline differs.",
      "<b>Firm</b>",
      `${"word ".repeat(26)}.`,
    ].forEach((text) => expect(isSafeWording(text, 200), text).toBe(false));
  });
});
