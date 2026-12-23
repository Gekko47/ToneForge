import { describe, expect, it } from "vitest";
import { valueOf } from "./measureFixture";
import { dimensionsWith } from "./measureFixture";

function value(
  overrides: Parameters<typeof dimensionsWith>[0],
  dimension: "T2" | "T3" | "T5",
  field: string,
) {
  return valueOf(dimensionsWith(overrides), dimension, field as Parameters<typeof valueOf>[2]);
}

describe("T2 voice dimensions", () => {
  it("maps voice.person at the 0.5 per-100-word edges", () => {
    expect(
      value({ wordCount: 200, markers: { firstPersonSingular: 1 } }, "T2", "voice.person"),
    ).toBe("first");
    expect(
      value({ wordCount: 201, markers: { firstPersonSingular: 1 } }, "T2", "voice.person"),
    ).toBe("impersonal");
    expect(value({ wordCount: 200, markers: { firstPersonPlural: 1 } }, "T2", "voice.person")).toBe(
      "first",
    );
    expect(value({ wordCount: 200, markers: { thirdPersonAuthor: 1 } }, "T2", "voice.person")).toBe(
      "third",
    );
    expect(
      value(
        {
          wordCount: 200,
          markers: { firstPersonSingular: 1, thirdPersonAuthor: 1 },
        },
        "T2",
        "voice.person",
      ),
    ).toBe("mixed");
    expect(value({ wordCount: 200, markers: { secondPerson: 5 } }, "T2", "voice.person")).toBe(
      "impersonal",
    );
  });

  it("maps voice.construction from passive sentence shares", () => {
    const construction = (sentenceCount: number, passiveSentences: number) =>
      value({ sentenceCount, passiveSentences }, "T2", "voice.construction");
    expect(construction(8, 1)).toBe("active");
    expect(construction(8, 2)).toBe("balanced");
    expect(construction(8, 4)).toBe("balanced");
    expect(construction(8, 5)).toBe("passive");
    expect(construction(10, 0)).toBe("active");
  });

  it("maps voice.authorialPresence at the explicit boundary", () => {
    expect(
      value(
        { wordCount: 100, markers: { firstPersonSingular: 2 } },
        "T2",
        "voice.authorialPresence",
      ),
    ).toBe("explicit");
    expect(
      value(
        { wordCount: 100, markers: { firstPersonSingular: 1 } },
        "T2",
        "voice.authorialPresence",
      ),
    ).toBe("restrained");
    expect(
      value({ wordCount: 100, markers: { thirdPersonAuthor: 1 } }, "T2", "voice.authorialPresence"),
    ).toBe("restrained");
    expect(value({ wordCount: 100, markers: {} }, "T2", "voice.authorialPresence")).toBe("absent");
  });
});

describe("T3 formality dimensions", () => {
  it("computes the weighted formality score and clamps it", () => {
    expect(
      value(
        {
          wordCount: 100,
          markers: { contractions: 5, legalistic: 1 },
        },
        "T3",
        "formality.score",
      ),
    ).toBe(25);
    expect(value({ wordCount: 100, markers: { contractions: 20 } }, "T3", "formality.score")).toBe(
      0,
    );
    expect(value({ wordCount: 100, markers: { legalistic: 20 } }, "T3", "formality.score")).toBe(
      100,
    );
  });

  it("maps formality.label at each formalityLabel band edge", () => {
    const labelAt = (wordCount: number, markers: Record<string, number>) =>
      value({ wordCount, markers }, "T3", "formality.label");
    expect(labelAt(100, { contractions: 5, legalistic: 1 })).toBe("informal");
    expect(labelAt(100, { contractions: 3, colloquialisms: 1 })).toBe("neutral");
    expect(labelAt(100, { colloquialisms: 1 })).toBe("neutral");
    expect(labelAt(100, { contractions: 1, secondPerson: 1, legalistic: 1 })).toBe("formal");
    expect(labelAt(100, { legalistic: 3 })).toBe("formal");
    expect(labelAt(100, { legalistic: 8, contractions: 3 })).toBe("highly formal");
  });
});

describe("T5 assertion strength", () => {
  const strength = (overrides: Parameters<typeof dimensionsWith>[0]) =>
    value(overrides, "T5", "assertionStyle.strength");

  it("matches conditional, provisional, categorical and qualified in order", () => {
    expect(strength({ sentenceCount: 10, conditionalSentences: 3 })).toBe("conditional");
    expect(strength({ sentenceCount: 10, conditionalSentences: 2 })).toBe("qualified");
    expect(
      strength({
        sentenceCount: 10,
        conditionalSentences: 0,
        hedgeSentences: 6,
        hedgeSignalCount: 1,
      }),
    ).toBe("provisional");
    expect(
      strength({
        sentenceCount: 10,
        conditionalSentences: 0,
        hedgeSentences: 5,
        hedgeSignalCount: 1,
      }),
    ).toBe("qualified");
    expect(
      strength({
        sentenceCount: 10,
        conditionalSentences: 0,
        hedgeSentences: 0,
        hedgeSignalCount: 0,
        markers: { boosters: 1 },
      }),
    ).toBe("categorical");
    expect(
      strength({
        sentenceCount: 10,
        conditionalSentences: 0,
        hedgeSentences: 0,
        hedgeSignalCount: 0,
        markers: {},
      }),
    ).toBe("qualified");
  });

  it("prefers conditional when both conditional and hedge shares pass", () => {
    expect(strength({ sentenceCount: 10, conditionalSentences: 3, hedgeSentences: 6 })).toBe(
      "conditional",
    );
  });
});
