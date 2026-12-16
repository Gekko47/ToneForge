import { describe, expect, it } from "vitest";
import { toSentenceCase, toTitleCase } from "../../../../src/shared/utils/caseConversion";

describe("toSentenceCase", () => {
  it("lowercases and capitalises sentence starts after terminal punctuation", () => {
    expect(toSentenceCase("HELLO WORLD. THIS IS A TEST? YES!")).toBe(
      "Hello world. This is a test? Yes!",
    );
  });

  it("leaves an empty string empty", () => {
    expect(toSentenceCase("")).toBe("");
  });
});

describe("toTitleCase", () => {
  it("keeps small words lowercase inside the title and capitalises edges", () => {
    expect(toTitleCase("the guide to the galaxy")).toBe("The Guide to the Galaxy");
  });

  it("preserves all-caps acronyms", () => {
    expect(toTitleCase("using API and SQL in tone")).toBe("Using API and SQL in Tone");
  });

  it("leaves whitespace intact", () => {
    expect(toTitleCase("  hello   world  ")).toBe("  Hello   World  ");
  });
});
