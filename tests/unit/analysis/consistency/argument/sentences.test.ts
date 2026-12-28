import { describe, expect, it } from "vitest";
import {
  isOwnOpinion,
  isPartyAccount,
  isPlainlyOpinion,
  rootsOf,
  type ReportSentence,
} from "../../../../../src/analysis/consistency/argument/sentences";
import type { ExpertReportClaim } from "../../../../../src/analysis/consistency/contracts";
import { claim } from "../../../../fixtures/consistencyClaims";

const sentence = (text: string, labels: Partial<ExpertReportClaim>): ReportSentence => ({
  id: "n1",
  text,
  inContext: text,
  start: 0,
  end: text.length,
  section: "Background",
  sectionId: "s-1",
  paragraphId: "p-1-0",
  order: 1,
  claims: [claim(labels)],
  roots: rootsOf(text),
});

/** The label pairs below are ones a live model gave to these kinds of sentence. */
describe("what a sentence is, when the model's labels disagree", () => {
  it("takes a plain fact as a fact, though it is also called the author's opinion", () => {
    const text = "The wall was designed for a load of 20 kN per square metre.";
    for (const claimClass of ["FACT_ASSERTION", "MEASUREMENT"] as const) {
      expect(isOwnOpinion(sentence(text, { claimClass, adoptionStatus: "author_opinion" }))).toBe(
        false,
      );
    }
  });

  it("still takes it as an opinion when the words or the class say so", () => {
    const held = { claimClass: "FACT_ASSERTION", adoptionStatus: "author_opinion" } as const;
    expect(isOwnOpinion(sentence("In my opinion the wall was too weak.", held))).toBe(true);
    expect(
      isOwnOpinion(
        sentence("The rain caused the slip.", { ...held, claimClass: "CAUSATION_POSITION" }),
      ),
    ).toBe(true);
  });

  it("asks for reasons only where the words, or the class and the author, say opinion", () => {
    const quote = "The quotation for the gate was £900.";
    const author = "author_opinion";
    const asks = (text: string, claimClass: "FACT_ASSERTION" | "VALUATION_POSITION") =>
      isPlainlyOpinion(sentence(text, { claimClass, adoptionStatus: author }));
    expect(asks(quote, "FACT_ASSERTION")).toBe(false);
    expect(asks("I consider that the gate was worth £900.", "FACT_ASSERTION")).toBe(true);
    expect(asks(quote, "VALUATION_POSITION")).toBe(true);
    const reported = { claimClass: "VALUATION_POSITION", adoptionStatus: "unknown" } as const;
    expect(isPlainlyOpinion(sentence(quote, reported))).toBe(false);
  });

  it("does not take a fact that names a party as that party's account", () => {
    const reported = {
      claimClass: "REPORTED_FACT",
      adoptionStatus: "reported_party_position",
    } as const;
    expect(isPartyAccount(sentence("The Contractor gave notice on 9 April.", reported))).toBe(
      false,
    );
    expect(
      isPartyAccount(sentence("The Contractor says that it gave notice on 9 April.", reported)),
    ).toBe(true);
  });
});
