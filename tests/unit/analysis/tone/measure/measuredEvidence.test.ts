import { describe, expect, it } from "vitest";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import {
  measuredDimensions,
  type MeasuredDimensionsInput,
} from "../../../../../src/analysis/tone/measure/measuredDimensions";
import { syntheticFeatures } from "./measureFixture";

const FILLER =
  "The group kept each item during the stage and the item stayed with the group during each stage.";

function withFiller(text: string, repetitions = 3): string {
  return `${text} ${Array.from({ length: repetitions }, () => FILLER).join(" ")}`;
}

function measuredFrom(text: string, toneAvoid: readonly string[] = []) {
  const features = computeFeatures(text, [], { toneAvoid });
  return measuredDimensions({ segmentId: "segment-evidence", text, features });
}

function evidenceOf(
  dimensions: readonly ReturnType<typeof measuredDimensions>[number][],
  dimension: string,
) {
  return dimensions.find((entry) => entry.dimension === dimension)?.evidence ?? [];
}

function expectExactSlice(text: string, span: { start: number; end: number; excerpt: string }) {
  expect(span.excerpt).toBe(text.slice(span.start, span.end));
  expect(span.excerpt.length).toBeLessThanOrEqual(160);
}

describe("measured evidence windows", () => {
  it("uses the trimmed sentence when it fits and slices it exactly", () => {
    const text = withFiller("The panel clearly agrees. The record is complete.");
    const evidence = evidenceOf(measuredFrom(text), "T5");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]?.excerpt).toBe("The panel clearly agrees.");
    expect(evidence[0]?.start).toBe(0);
    expect(evidence[0]?.end).toBe("The panel clearly agrees.".length);
    expectExactSlice(text, evidence[0]!);
  });

  it("centres a window in a long sentence and clamps it to the sentence edges", () => {
    const filler = "the panel reviewed the available records and considered the schedule ".repeat(
      5,
    );
    const centredText = `The panel ${filler}clearly ${filler}reviewed the report.`;
    const centred = evidenceOf(measuredFrom(centredText), "T5")[0]!;
    const hitStart = centredText.indexOf("clearly");
    const expectedStart = hitStart - Math.floor((160 - "clearly".length) / 2);
    expect(centred.start).toBe(expectedStart);
    expect(centred.end).toBe(expectedStart + 160);
    expectExactSlice(centredText, centred);

    const leftText = `Clearly ${filler}reviewed the report.`;
    const left = evidenceOf(measuredFrom(leftText), "T5")[0]!;
    expect(left.start).toBe(0);
    expect(left.end).toBe(160);
    expectExactSlice(leftText, left);

    const rightText = `The panel ${filler}reviewed the report clearly.`;
    const right = evidenceOf(measuredFrom(rightText), "T5")[0]!;
    expect(right.start).toBe(rightText.length - 160);
    expect(right.end).toBe(rightText.length);
    expectExactSlice(rightText, right);
  });

  it("uses the long-hit override and truncates the hit end", () => {
    const text = `Lead ${"x".repeat(180)} tail`;
    const input: MeasuredDimensionsInput = {
      segmentId: "segment-long-hit",
      text,
      features: syntheticFeatures({
        hits: { toneAvoid: [{ start: 5, end: 185 }] },
        toneAvoidCount: 1,
      }),
    };
    const evidence = evidenceOf(measuredDimensions(input), "T15");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]?.start).toBe(5);
    expect(evidence[0]?.end).toBe(165);
    expect(evidence[0]?.excerpt).toBe(text.slice(5, 165));
    expect(evidence[0]!.end).toBeLessThan(185);
    expectExactSlice(text, evidence[0]!);
  });

  it("caps evidence at three spans and de-duplicates repeated excerpts", () => {
    const fourSentences = withFiller(
      "The panel clearly agrees. The panel definitely agrees. " +
        "The panel obviously agrees. The panel may agree.",
    );
    const capped = evidenceOf(measuredFrom(fourSentences), "T5");
    expect(capped).toHaveLength(3);
    expect(capped.map((span) => span.excerpt)).toEqual([
      "The panel clearly agrees.",
      "The panel definitely agrees.",
      "The panel obviously agrees.",
    ]);

    const oneSentence = withFiller("The panel clearly definitely agrees.");
    const deduped = evidenceOf(measuredFrom(oneSentence), "T5");
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.excerpt).toBe("The panel clearly definitely agrees.");
  });

  it("filters excluded above hits before the cap and evidence selection", () => {
    const text = withFiller(
      "The section above is noted. The table above is noted. The figure above is noted. " +
        "The note above is noted. The panel may apply.",
    );
    const evidence = evidenceOf(measuredFrom(text), "T8");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]?.excerpt).toBe("The panel may apply.");
  });

  it("surfaces a sentence-initial connective after mid-sentence connectives", () => {
    const text =
      "The report notes one point however the record is clear. " +
      "The report notes two points however the record is clear. " +
      "The report notes three points however the record is clear. " +
      "The report notes four points however the record is clear. " +
      "However the fifth point is clear.";
    const evidence = evidenceOf(measuredFrom(text), "T13");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]?.excerpt).toBe("However the fifth point is clear.");
  });

  it("reports both first and third person evidence for mixed voice and none for second person", () => {
    const mixed = measuredFrom(withFiller("I reviewed the report. The author agrees."));
    const mixedVoice = mixed.find((entry) => entry.dimension === "T2");
    expect(mixedVoice?.values.find((value) => value.field === "voice.person")?.value).toBe("mixed");
    expect(evidenceOf(mixed, "T2").map((span) => span.excerpt)).toEqual([
      "I reviewed the report.",
      "The author agrees.",
    ]);

    const secondPerson = measuredFrom(withFiller("You reviewed the report. You agree."));
    expect(
      secondPerson
        .find((entry) => entry.dimension === "T2")
        ?.values.find((value) => value.field === "voice.person")?.value,
    ).toBe("impersonal");
    expect(evidenceOf(secondPerson, "T2")).toEqual([]);
  });
});
