import { describe, expect, it } from "vitest";
import { inferBaseline } from "../../../../../src/analysis/tone/baseline/inferBaseline";
import { resolveBaseline } from "../../../../../src/analysis/tone/baseline/resolveBaseline";
import {
  aggregateObservations,
  type WeightedObservation,
} from "../../../../../src/analysis/tone/compare/aggregate";
import { subcategoryFor } from "../../../../../src/analysis/tone/compare/comparisonPlan";
import { detectDepartures } from "../../../../../src/analysis/tone/compare/departures";
import { fieldDimension } from "../../../../../src/analysis/tone/compare/fieldRules";
import { potentialSeverity, severityFor } from "../../../../../src/analysis/tone/compare/severity";
import { toneDimensionById } from "../../../../../src/analysis/tone/contracts/dimensions";
import { OBSERVED_FIELD_IDS } from "../../../../../src/analysis/tone/contracts/observedFields";
import { SemanticStyleProfileSchema } from "../../../../../src/core/domain/SemanticStyleProfile";
import { observed, strength, uniform } from "./observationFixture";

function run(entries: WeightedObservation[], semantic?: unknown) {
  const baselines = resolveBaseline({
    aggregate: aggregateObservations(entries),
    resolvedPolicy:
      semantic === undefined
        ? undefined
        : {
            semantic: SemanticStyleProfileSchema.parse(semantic),
            editorial: { explicitFields: [] },
          },
  });
  return detectDepartures({ entries, baselines });
}

const usual = () => uniform(6, [strength("qualified")]);
const odd = (id: string, section: string, extra: Partial<Parameters<typeof observed>[0]> = {}) =>
  observed({ id, section, values: [strength("categorical")], ...extra });

describe("detectDepartures", () => {
  it("raises one card for a formality difference, from the label", () => {
    const formality = (score: number, label: string) => [
      { field: "formality.score" as const, value: score },
      { field: "formality.label" as const, value: label },
    ];
    const entries = [
      ...uniform(6, formality(75, "formal")),
      observed({ id: "odd", section: "section-9", values: formality(30, "informal") }),
    ];
    expect(run(entries).candidates.map((entry) => entry.field)).toEqual(["formality.label"]);
    expect(
      inferBaseline(aggregateObservations(entries)).entries.map((entry) => entry.field),
    ).not.toContain("formality.score");
  });

  it("flags a stable departure from the document with its passage", () => {
    const result = run([...usual(), odd("odd", "section-9")]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toMatchObject({
      dimension: "T5",
      comparedWith: "document",
      observed: "categorical",
      expected: false,
      documentLevel: false,
      subcategory: "definitive",
      steps: 1,
    });
  });

  it("takes an impersonal voice as usual among the facts, but not in the opinion's place", () => {
    const voice = (value: string) => [{ field: "voice.person" as const, value }];
    const expected = (fn: "background" | "recommendations", value: string, usually: string) =>
      run([
        ...uniform(6, voice(usually)),
        observed({ id: "odd", section: "section-9", fn, values: voice(value) }),
      ]).candidates.map((entry) => entry.expected);
    expect(expected("background", "impersonal", "first")).toEqual([true]);
    expect(expected("background", "first", "impersonal")).toEqual([false]);
    expect(expected("recommendations", "impersonal", "first")).toEqual([false]);
  });

  it("does not take what one passage happens to cite as a change of tone", () => {
    const attribution = (value: string) => [
      { field: "evidenceFraming.attribution" as const, value },
    ];
    const fields = (value: string) =>
      run([
        ...uniform(6, attribution("systematic")),
        observed({ id: "odd", section: "section-9", values: attribution(value) }),
      ]).candidates.map((entry) => entry.field);
    expect(fields("occasional")).toEqual([]);
    expect(fields("none")).toEqual(["evidenceFraming.attribution"]);
  });

  it("marks a departure the section purpose explains as expected", () => {
    const result = run([...usual(), odd("odd", "section-9", { fn: "conclusions" })]);
    expect(result.candidates[0]?.expected).toBe(true);
    expect(severityFor("T5", true, "confirmed")).toBe("informational");
  });

  it("merges contiguous segments and promotes a repeated departure", () => {
    const merged = run([...usual(), odd("a", "section-9"), odd("b", "section-9")]);
    expect(merged.candidates).toHaveLength(1);
    expect(merged.candidates[0]?.segmentIds).toEqual(["a", "b"]);
    const wide = run([...usual(), ...usual(), odd("a", "x"), odd("b", "y"), odd("c", "z")]);
    expect(wide.candidates).toHaveLength(1);
    expect(wide.candidates[0]).toMatchObject({ documentLevel: true, sectionIds: ["x", "y", "z"] });
  });

  it("compares purpose-bound dimensions only within the same purpose", () => {
    const rhetoric = (value: string) => [{ field: "rhetoricalStyle" as const, value }];
    const entries = [
      ...uniform(6, rhetoric("forensic")),
      ...["a", "b", "c"].map((id) =>
        observed({ id, section: id, values: rhetoric("narrative"), fn: "chronology" }),
      ),
    ];
    expect(run(entries).candidates).toEqual([]);
  });

  it("raises minor dimensions only when three sections share them", () => {
    const register = (value: string) => [{ field: "register.primary" as const, value }];
    const base = uniform(9, register("expert"));
    const one = observed({ id: "a", section: "x", values: register("plain") });
    expect(run([...base, one]).candidates).toEqual([]);
    const three = ["x", "y", "z"].map((id) =>
      observed({ id, section: id, values: register("plain") }),
    );
    expect(run([...base, ...three]).candidates).toHaveLength(1);
  });

  it("lists descriptive differences without raising issues", () => {
    const transitions = (value: string) => [{ field: "transitions" as const, value }];
    const entries = [
      ...uniform(6, transitions("restrained")),
      observed({ id: "a", section: "x", values: transitions("explicit") }),
    ];
    const result = run(entries);
    expect(result.candidates).toEqual([]);
    expect(result.descriptive).toEqual([{ sectionId: "x", dimension: "T13" }]);
  });

  it("checks the profile without dropping the document comparison", () => {
    const result = run([...usual(), odd("odd", "section-9")], {
      assertionStyle: { strength: "provisional" },
    });
    const targets = new Set(result.candidates.map((entry) => entry.comparedWith));
    expect(targets).toEqual(new Set(["document", "profile"]));
  });

  it("caps candidates per dimension and says how many were dropped", () => {
    // Thirty separate passages of one section, so none of them merge.
    const separated = Array.from({ length: 30 }, (_unused, index) => [
      odd(`o${index}`, "x", { words: 40 }),
      observed({ id: `g${index}`, section: "x", values: [] }),
    ]).flat();
    const result = run([...uniform(200, [strength("qualified")]), ...separated]);
    expect(result.candidates).toHaveLength(20);
    expect(result.capped).toBe(10);
  });
});

describe("severity and subcategories", () => {
  it("never exceeds low without adjudication", () => {
    expect(potentialSeverity("T5")).toBe("high");
    expect(severityFor("T5", false, "not_run")).toBe("low");
    expect(severityFor("T5", false, "confirmed")).toBe("high");
    expect(severityFor("T5", false, "downgraded")).toBe("medium");
    expect(severityFor("T2", false, "confirmed")).toBe("medium");
    expect(severityFor("T3", false, "confirmed")).toBe("low");
  });

  it("names only registry subcategories", () => {
    OBSERVED_FIELD_IDS.filter((field) => field !== "formality.score").forEach((field) => {
      const dimension = fieldDimension(field);
      expect(toneDimensionById(dimension).subcategories, field).toContain(
        subcategoryFor(field, dimension, "anything"),
      );
    });
  });
});

describe("a difference the section's genre explains, in one direction only", () => {
  const expectedIn = (
    field: "evidenceFraming.attribution" | "qualificationStyle.frequency",
    fn: "executive_summary" | "conclusions" | "findings" | "opinion" | "analysis",
    value: string,
    usually: string,
  ) =>
    run([
      ...uniform(6, [{ field, value: usually }]),
      // Three sections, so a difference in one field is raised whatever its surface.
      ...[7, 8, 9].map((n) =>
        observed({ id: `odd${n}`, section: `section-${n}`, fn, values: [{ field, value }] }),
      ),
    ]).candidates.map((entry) => entry.expected);

  it.each([
    ["evidenceFraming.attribution", "executive_summary", "none", "systematic"],
    ["evidenceFraming.attribution", "conclusions", "occasional", "systematic"],
    ["qualificationStyle.frequency", "findings", "frequent", "rare"],
    ["qualificationStyle.frequency", "opinion", "occasional", "rare"],
  ] as const)("takes %s as usual in %s: %s", (field, fn, value, usually) => {
    expect(expectedIn(field, fn, value, usually)).toEqual([true]);
  });

  it.each([
    ["evidenceFraming.attribution", "executive_summary", "systematic", "none"],
    ["evidenceFraming.attribution", "analysis", "none", "systematic"],
    ["qualificationStyle.frequency", "findings", "rare", "frequent"],
    ["qualificationStyle.frequency", "analysis", "frequent", "rare"],
  ] as const)("still finds %s in %s: %s", (field, fn, value, usually) => {
    expect(expectedIn(field, fn, value, usually)).toEqual([false]);
  });
});
