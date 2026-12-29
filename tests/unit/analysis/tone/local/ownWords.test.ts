/** Whose words they are, and which of them argue. */
import { describe, expect, it } from "vitest";
import type { LocalToneCheck } from "../../../../../src/analysis/tone/local/localTone";
import { localTone } from "../../../../helpers/inventedTone";

const found = (lines: readonly string[], check: LocalToneCheck) =>
  localTone(lines).findings.filter((finding) => finding.check === check);
const places = (line: string, check: LocalToneCheck): string[] =>
  found(["# Analysis", line], check).flatMap((finding) => finding.places.map(({ text }) => text));

describe("“as clearly” compares only when a second “as” follows", () => {
  it.each([
    "I would describe the repair as plainly wrong.",
    "I regard the figure as clearly inflated.",
  ])("finds %j", (line) => {
    expect(places(line, "advocacy")).toHaveLength(1);
  });

  it.each([
    "The second door was marked as clearly as the first.",
    "The route is as clearly shown in Figure 2.",
  ])("stays quiet on %j", (line) => {
    expect(places(line, "advocacy")).toEqual([]);
  });
});

describe("loaded words added for conduct and degree", () => {
  it.each([
    "The roofer was reckless.",
    "The hoist was used recklessly.",
    "The state of the stair is deeply troubling.",
    "The delay in replying is wholly unacceptable.",
    "The rate charged is entirely unreasonable.",
    "The added charge is totally unjustified.",
    "This was a manifest breach of the lease.",
    "This was a patent failure to inspect.",
    "The work shows unacceptable conduct.",
    "The work shows a careless attitude to safety.",
    "The handling of the keys can fairly be described as careless.",
  ])("finds %j", (line) => {
    expect(places(line, "advocacy")).toHaveLength(1);
  });

  it.each([
    "The certificate contains a manifest error.",
    "The patent application was filed in June.",
    "The loose rail is an unacceptable risk under the standard.",
    "The rate is unreasonable.",
    "A careless reading of the drawing is possible.",
  ])("stays quiet on %j", (line) => {
    expect(places(line, "advocacy")).toEqual([]);
  });
});

describe("legal conclusions in the report's own quoted words", () => {
  it.each([
    "My conclusion says “the landlord was in breach”.",
    "My report says that “the landlord was in breach”.",
    "The executive summary says “the landlord was in breach”.",
    "Section 4 of this report says “the landlord was in breach”.",
    "The installer can fairly be described as negligent.",
  ])("asks about %j", (line) => {
    expect(places(line, "legal")).toHaveLength(1);
  });

  it.each([
    "The witness said “he was negligent”.",
    "The report says “the tenant was in breach”.",
    "Mr Oakes says in the summary that the tenant was negligent.",
    "This is not a finding that the landlord is liable.",
    "This is not a ruling that the tenant was in breach.",
  ])("stays quiet on %j", (line) => {
    expect(places(line, "legal")).toEqual([]);
  });
});

describe("“the author” as a name for the expert", () => {
  const first =
    "I inspected the loft and I measured the timbers on two visits in the spring of that year.";
  const changed = (line: string) =>
    found(["# Analysis", first, line], "neighbour").filter(({ headline }) =>
      headline.includes("the author"),
    );

  it.each([
    "The author remains satisfied that the timbers in the loft were sound at the time of the visit.",
    "In May the author has inspected the timbers in the loft and the joists below them.",
  ])("finds it as the subject in %j", (line) => {
    expect(changed(line)).toHaveLength(1);
  });

  it.each([
    "Whether the timbers in the loft need treatment is a question for the author to consider.",
    "A copy of the survey of the timbers in the loft was sent to the author in the spring.",
  ])("stays quiet on %j", (line) => {
    expect(changed(line)).toEqual([]);
  });
});
