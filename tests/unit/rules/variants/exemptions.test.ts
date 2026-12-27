import { describe, expect, it } from "vitest";
import {
  buildNodeExemptionIndex,
  configuredExceptionSet,
  findExemptionReason,
} from "../../../../src/rules/variants/exemptions";

function reasonAt(
  text: string,
  surface: string,
  options: { configured?: string[]; protectedNode?: boolean } = {},
) {
  const start = text.indexOf(surface);
  expect(start).toBeGreaterThanOrEqual(0);
  return findExemptionReason({
    text,
    start,
    end: start + surface.length,
    hitText: surface,
    index: buildNodeExemptionIndex(text),
    ...(options.configured === undefined
      ? {}
      : { configuredExceptions: configuredExceptionSet(options.configured) }),
    ...(options.protectedNode === undefined ? {} : { protectedNode: options.protectedNode }),
  });
}

describe("variant exemptions", () => {
  it("exempts quoted text using the shared quotation detector", () => {
    const text = 'The author wrote "the organisation grew" in the report.';
    expect(reasonAt(text, "organisation")).toBe("quoted");
  });

  it("exempts URLs, emails and inline code", () => {
    expect(reasonAt("See https://example.com/organisation for details.", "organisation")).toBe(
      "url",
    );
    expect(reasonAt("Write to team@organisation.example for help.", "organisation")).toBe("email");
    expect(reasonAt("Call `organisation` from the script.", "organisation")).toBe("code");
  });

  it("exempts a capitalised occurrence mid-sentence as proper-name adjacency", () => {
    expect(reasonAt("We visited Organisation House yesterday.", "Organisation")).toBe("properName");
    expect(reasonAt("Organisation is the first word.", "Organisation")).toBeUndefined();
    expect(reasonAt("It grew.\u0002 Organisation is next.", "Organisation")).toBeUndefined();
    expect(reasonAt("He said, Organisation is next.", "Organisation")).toBe("properName");
  });

  it("exempts a sentence-initial capitalised organisation run ending in a suffix", () => {
    expect(reasonAt("Color Matters Ltd supplied the paint.", "Color")).toBe("properName");
    expect(reasonAt("Colour Matters LLP is the author.", "Colour")).toBe("properName");
    expect(reasonAt("Colour Matters is the topic.", "Colour")).toBeUndefined();
  });

  it("exempts configured exceptions case-insensitively", () => {
    const text = "The organisation name is fixed.";
    expect(reasonAt(text, "organisation", { configured: ["ORGANISATION"] })).toBe(
      "configuredException",
    );
    expect(reasonAt(text, "organisation", { configured: ["other"] })).toBeUndefined();
  });

  it("exempts protected nodes before any other reason", () => {
    const text = 'We refer to "organisation" here.';
    expect(reasonAt(text, "organisation", { protectedNode: true })).toBe("protected");
  });

  it("merges overlapping masks and preserves the stronger reason", () => {
    const text = '"Visit https://example.com/x today"';
    const index = buildNodeExemptionIndex(text);
    expect(index.ranges.length).toBe(1);
    expect(index.ranges[0]?.reason).toBe("quoted");
    expect(
      findExemptionReason({
        text,
        start: text.indexOf("https"),
        end: text.indexOf("https") + 5,
        hitText: "https",
        index,
      }),
    ).toBe("quoted");
  });

  it("returns undefined when no range overlaps", () => {
    const text = "The ordinary sentence has no exemption.";
    const index = buildNodeExemptionIndex(text);
    expect(
      findExemptionReason({
        text,
        start: 4,
        end: 12,
        hitText: "ordinary",
        index,
      }),
    ).toBeUndefined();
    expect(index.ranges).toEqual([]);
  });
});
