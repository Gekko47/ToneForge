import { describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { CONSISTENCY_CONFIRMATION_CAP } from "../../../../../src/analysis/consistency/constants";
import type { ConsistencyIssue } from "../../../../../src/analysis/consistency/contracts";
import {
  confirmationPrompt,
  emptyVerificationCounters,
  evidenceGate,
  quotedValues,
  valuesAgreeOnReparse,
  verifyIssues,
} from "../../../../../src/analysis/consistency/verification";

const LEFT = "The delay was ten days.";
const RIGHT = "The delay was twenty days.";
const DOCUMENT = `${LEFT}\n\n${RIGHT}`;

function issue(overrides: Partial<ConsistencyIssue> = {}): ConsistencyIssue {
  return {
    checkId: "C7",
    fingerprint: "f",
    title: "t",
    detail: "d",
    severity: "warning",
    confidence: 0.9,
    actionable: true,
    nodeIds: ["a", "b"],
    ranges: {
      left: { start: 0, end: LEFT.length },
      right: { start: LEFT.length + 2, end: DOCUMENT.length },
    },
    evidence: { left: LEFT, right: RIGHT, sectionLeft: "A", sectionRight: "B" },
    ...overrides,
  };
}

const judged = issue({
  whyConfidence: [{ label: "x", strength: "y", provenance: "system_one" }],
});

function second(answer = "yes", model = "other-model"): LlmProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    name: "general",
    calls,
    complete: async (request) => {
      calls.push(request.prompt);
      return { text: `{"contradiction":"${answer}"}`, model };
    },
  };
}

const adjudicator = { provider: "decider", model: "decider-model" };

async function grade(
  subject: ConsistencyIssue,
  provider?: LlmProvider,
  identity: typeof adjudicator | undefined = adjudicator,
) {
  return verifyIssues([subject], {
    document: DOCUMENT,
    provider,
    model: "other-model",
    adjudicator: identity,
  });
}

describe("G1 evidence gate", () => {
  it("accepts quotes found apart from whitespace", () => {
    expect(evidenceGate(issue(), DOCUMENT)).toBe("verified");
    expect(evidenceGate(issue(), DOCUMENT.replace(/ /g, "  "))).toBe("verified");
  });

  it("withholds and counts a quote the document does not contain", async () => {
    const result = await verifyIssues(
      [issue({ evidence: { ...issue().evidence, right: "Never written." } })],
      { document: DOCUMENT, provider: undefined, model: "", adjudicator: undefined },
    );
    expect(result.issues).toEqual([]);
    expect(result.counters.unverifiedEvidence).toBe(1);
  });

  it("demotes a repeated quote whose recorded place is wrong", async () => {
    const document = `${DOCUMENT}\n\n${LEFT}`;
    const moved = issue({
      ranges: { left: { start: 3, end: 9 }, right: issue().ranges!.right },
    });
    expect(evidenceGate(moved, document)).toBe("ambiguous");
    const result = await verifyIssues([moved], {
      document,
      provider: undefined,
      model: "",
      adjudicator: undefined,
    });
    expect(result.issues[0]?.verification?.tier).toBe("possible");
  });
});

describe("G2 value re-parse", () => {
  it.each([
    ["It runs 10 km.", "It runs 10,000 m.", true],
    ["It runs 10 km.", "It runs 10 kilometres.", true],
    ["It cost about £1.2 million.", "It cost £1.4 million.", false],
    ["It took about 100 days.", "It took 98 days.", true],
    ["It took 100 days.", "It took 98 days.", false],
    ["Dated 2026-03-05.", "Dated 5 March 2026.", true],
    ["Dated 2026-03-05.", "Dated 6 March 2026.", false],
    ["It was late.", "It took 98 days.", false],
    ["It took 3 to 5 days.", "It took 5 days.", false],
  ])("%s / %s agree: %s", (left, right, agrees) => {
    expect(valuesAgreeOnReparse("C2", left, right)).toBe(agrees);
  });

  it("leaves checks that do not compare values alone", () => {
    expect(valuesAgreeOnReparse("C7", "10 km", "10,000 m")).toBe(false);
    expect(quotedValues("no figures")).toEqual([]);
  });

  it("demotes, never removes, and counts", async () => {
    const left = "It runs 10 km.";
    const right = "It runs 10,000 m.";
    const result = await verifyIssues(
      [issue({ checkId: "C6", evidence: { ...issue().evidence, left, right } })],
      { document: `${left} ${right}`, provider: undefined, model: "", adjudicator: undefined },
    );
    expect(result.issues[0]?.verification?.tier).toBe("possible");
    expect(result.counters.valueReparseOverrides).toBe(1);
  });
});

describe("G3 confirmation", () => {
  it("grades a proven conflict as direct without any call", async () => {
    const provider = second();
    const result = await grade(issue(), provider);
    expect(result.issues[0]?.verification).toEqual({
      tier: "direct",
      confidence: "high",
      label: "found by direct comparison",
    });
    expect(provider.calls).toEqual([]);
  });

  it("confirms with a different provider and model, sending the quotes alone", async () => {
    const provider = second();
    const result = await grade(judged, provider);
    expect(result.issues[0]?.verification?.label).toBe("confirmed by a second model");
    expect(result.counters.confirmationCorroborated).toBe(1);
    expect(provider.calls).toEqual([confirmationPrompt(judged)]);
    expect(provider.calls[0]).not.toContain("Reason");
  });

  it.each([
    ["no provider", undefined, adjudicator],
    ["no adjudicator identity", second(), undefined],
    ["the same provider", second(), { provider: "general", model: "decider-model" }],
    ["the same model", second("yes", "decider-model"), adjudicator],
    ["an unnamed model", second("yes", "unknown"), adjudicator],
    [
      "a failing call",
      { name: "general", complete: () => Promise.reject(new Error("down")) },
      adjudicator,
    ],
  ])("never says second model or independent with %s", async (_name, provider, identity) => {
    const result = await verifyIssues([judged], {
      document: DOCUMENT,
      provider,
      model: "other-model",
      adjudicator: identity,
    });
    expect(result.issues[0]?.verification?.tier).toBe("possible");
    expect(result.counters.confirmationUnavailable).toBe(1);
    expect(result.issues[0]?.verification?.label).not.toMatch(/second model|independent/);
  });

  /* The owner's decision of 27 December 2026 (ADR-0199). */
  it.each([
    ["openai/gpt-oss-120b", "typesafe/jev-1.16", true],
    ["openai/gpt-oss-120b", "openai/gpt-5-mini", false],
    ["openai/gpt-oss-120b", "OpenAI/gpt-5-mini", false],
    ["gpt-oss-120b", "typesafe/jev-1.16", false],
    ["openrouter/auto", "typesafe/jev-1.16", false],
  ])("through one provider, %s may confirm %s: %s", async (model, judge, allowed) => {
    const provider = { ...second("yes", model), name: "openrouter" };
    const { issues } = await verifyIssues([judged], {
      document: DOCUMENT,
      provider,
      model,
      adjudicator: { provider: "openrouter", model: judge },
    });
    expect(issues[0]?.verification?.tier).toBe(allowed ? "second_model" : "possible");
    expect(provider.calls).toHaveLength(allowed ? 1 : 0);
  });

  it("does not count an answer that came from the judge's own maker after all", async () => {
    const provider = { ...second("yes", "typesafe/other"), name: "openrouter" };
    const { counters } = await verifyIssues([judged], {
      document: DOCUMENT,
      provider,
      model: "openai/gpt-oss-120b",
      adjudicator: { provider: "openrouter", model: "typesafe/jev-1.16" },
    });
    expect(counters.confirmationUnavailable).toBe(1);
  });

  it.each([
    ["yes", "confirmationCorroborated", "confirmed by a second model"],
    [" NO ", "confirmationDisagreed", "not confirmed: a second model disagreed"],
    ["Unclear", "confirmationUnclear", "not confirmed: a second model could not tell"],
    ["perhaps", "confirmationUnavailable", "not confirmed"],
  ] as const)("gives the reply %j its own result and words", async (answer, counter, label) => {
    const { issues, counters } = await grade(judged, second(answer));
    expect(counters).toEqual({ ...emptyVerificationCounters(), [counter]: 1 });
    expect(issues[0]?.verification?.label).toBe(label);
  });

  it("leaves out a disputed pair only when its statements share few words", async () => {
    const other = "The lift was painted green on twenty days.";
    const apart = { ...judged, evidence: { ...judged.evidence, right: other } };
    const context = { document: `${LEFT}\n\n${other}`, model: "other-model", adjudicator };
    const refused = await verifyIssues([apart], { ...context, provider: second("no") });
    expect(refused.issues).toEqual([]);
    expect(refused.counters).toEqual({ ...emptyVerificationCounters(), disagreedNotShown: 1 });
    const unsure = await verifyIssues([apart], { ...context, provider: second("unclear") });
    expect(unsure.issues).toHaveLength(1);
  });

  it("leaves out a value pair read apart when it is disputed, however alike", async () => {
    const context = { document: DOCUMENT, provider: undefined, model: "other-model", adjudicator };
    const apart = (answer: string) =>
      verifyIssues([judged], {
        ...context,
        judgedApart: {
          issues: new Set([judged]),
          confirm: { ...context, provider: second(answer) },
        },
      });
    const refused = await apart("no");
    expect(refused.issues).toEqual([]);
    expect(refused.counters).toEqual({ ...emptyVerificationCounters(), disagreedNotShown: 1 });
    const unsure = await apart("unclear");
    expect(unsure.issues[0]?.verification?.label).toBe(
      "not confirmed: a second model could not tell",
    );
    const kept = await grade(judged, second("no"));
    expect(kept.issues).toHaveLength(1);
  });

  it("asks once more for a reply it cannot read, within the cap", async () => {
    const replies = ["I think so.", '{"contradiction":"yes"}'];
    const complete = vi.fn(async () => ({ text: replies.shift() ?? "", model: "other-model" }));
    const result = await grade(judged, { name: "general", complete });
    expect(result.counters.confirmationCorroborated).toBe(1);
    expect(complete).toHaveBeenCalledTimes(2);

    const unreadable = second("perhaps");
    const many = Array.from({ length: CONSISTENCY_CONFIRMATION_CAP }, () => judged);
    await verifyIssues(many, {
      document: DOCUMENT,
      provider: unreadable,
      model: "other-model",
      adjudicator,
    });
    expect(unreadable.calls).toHaveLength(CONSISTENCY_CONFIRMATION_CAP);
  });

  it("stops calling at the cap", async () => {
    const provider = second();
    const many = Array.from({ length: CONSISTENCY_CONFIRMATION_CAP + 2 }, () => judged);
    const result = await verifyIssues(many, {
      document: DOCUMENT,
      provider,
      model: "other-model",
      adjudicator,
    });
    expect(provider.calls).toHaveLength(CONSISTENCY_CONFIRMATION_CAP);
    expect(result.counters.confirmationCapped).toBe(2);
  });
});

describe("money suffixes and signs", () => {
  it.each([
    ["£5m", 5e6, "£"],
    ["£5k", 5e3, "£"],
    ["£5-million", 5e6, "£"],
    ["$2bn", 2e9, "$"],
    ["£5 trillion", 5e12, "£"],
    ["-5%", -5, "%"],
    ["-£5", -5, "£"],
    ["£-5", -5, "£"],
    ["£5pa", 5, "£pa"],
    ["5 m", 5, "m"],
  ])("reads %s", (quote, value, unit) => {
    expect(quotedValues(`It was ${quote}.`)).toMatchObject([{ value, unit }]);
  });

  it("reads a range as two unsigned figures and leaves trailing prose out", () => {
    expect(quotedValues("between 5-10 days").map((entry) => entry.value)).toEqual([5, 10]);
    expect(quotedValues("£500 budget")[0]?.raw).toBe("£500");
  });

  it.each([
    ["£5m", "£5k"],
    ["£5m", "£5"],
    ["-5%", "5%"],
    ["£5pa", "£5"],
  ])("does not agree %s with %s", (left, right) => {
    expect(valuesAgreeOnReparse("C2", left, right)).toBe(false);
  });
});
