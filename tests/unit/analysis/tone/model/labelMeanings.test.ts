import { describe, expect, it } from "vitest";
import { LABEL_MEANINGS } from "../../../../../src/analysis/tone/model/labelMeanings";
import { buildProfilePrompt } from "../../../../../src/analysis/tone/model/prompts";
import { MODEL_VOCABULARY } from "../../../../../src/analysis/tone/model/vocabulary";
import type { ToneDimensionId } from "../../../../../src/analysis/tone/contracts/dimensions";

const fields = Object.entries(MODEL_VOCABULARY).flatMap(([dimension, entries]) =>
  (entries ?? []).map((entry) => ({ dimension: dimension as ToneDimensionId, entry })),
);

describe("what each Tone label means (AI-9)", () => {
  it.each(fields.map(({ dimension, entry }) => [`${dimension}.${entry.key}`, dimension, entry]))(
    "defines exactly the answers permitted for %s",
    (_name, dimension, entry) => {
      const meaning = LABEL_MEANINGS[dimension as ToneDimensionId]?.[entry.key];
      const permitted = entry.values === "boolean" ? ["true", "false"] : [...entry.values];
      expect(meaning?.asks).toBeTruthy();
      expect(Object.keys(meaning?.labels ?? {}).sort()).toEqual([...permitted].sort());
      expect(Object.values(meaning?.labels ?? {}).every((text) => text.length > 0)).toBe(true);
    },
  );

  it("defines nothing the parser would refuse", () => {
    const defined = Object.entries(LABEL_MEANINGS).flatMap(([dimension, keys]) =>
      Object.keys(keys ?? {}).map((key) => `${dimension}.${key}`),
    );
    expect(defined.sort()).toEqual(
      fields.map(({ dimension, entry }) => `${dimension}.${entry.key}`).sort(),
    );
  });

  it("sends the meanings with the question", () => {
    const { systemPrompt } = buildProfilePrompt({
      batch: { segments: [] } as unknown as Parameters<typeof buildProfilePrompt>[0]["batch"],
      context: () => ({ sectionFunction: "analysis", classifySection: false }),
      vocabulary: MODEL_VOCABULARY,
      includeRawText: true,
    });
    expect(systemPrompt).toContain('conditional ("if the records are right');
    expect(systemPrompt).toContain("stance, list of up to 2: the writer's attitude.");
    expect(systemPrompt).toContain("Give the answer alone.");
  });
});
