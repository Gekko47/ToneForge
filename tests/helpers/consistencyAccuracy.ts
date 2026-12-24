/** Run one synthetic accuracy case with a scripted decider and a confirming model. */
import type { LlmProvider } from "../../src/ai/providers/LlmProvider";
import { runConsistencyReview } from "../../src/analysis/consistency/indexedEngine";
import type { ConsistencyIssue } from "../../src/analysis/consistency/contracts/report";
import { POSITIVES, TRAPS, type AccuracyCase } from "../fixtures/consistencyExpert/traps";

/** What a model says: whether these statements disagree. */
export type Judgement = (item: AccuracyCase) => boolean;

export const faithful: Judgement = (item) => item.conflicting;
export const overEager: Judgement = () => true;

function decider(conflicting: boolean): LlmProvider {
  return {
    name: "decider",
    complete: async (request) => {
      const asked = [...request.prompt.matchAll(/^Question (\S+) \((binary|choice)\):/gm)];
      const answers = asked.map((match) => {
        const id = match[1] ?? "";
        const question = id.slice(id.indexOf(":") + 1);
        // The section question has a neutral heading here: nothing is promised.
        const choice =
          conflicting && !id.startsWith("C9-0001:")
            ? "contradicts"
            : question === "E-SECTION-FULFILS-PROMISE"
              ? "fulfils"
              : "supports";
        const binary = /INCOMPATIBLE|EXCLUSIVE|CONFLICT|EXCEPTION/.test(question)
          ? conflicting
          : question === "E-QUALIFIER-RECONCILES"
            ? !conflicting
            : true;
        const answer = match[2] === "choice" ? choice : binary;
        return { questionId: id, answer, confidence: 0.95, reasoning: "scripted" };
      });
      return { text: JSON.stringify(answers), model: "decider-model" };
    },
  };
}

export async function reviewCase(
  item: AccuracyCase,
  deciding: Judgement,
  confirming: Judgement = faithful,
): Promise<ConsistencyIssue[]> {
  const claims = item.statements.map((entry, index) => ({
    ...entry.claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: entry.text },
  }));
  const general: LlmProvider = {
    name: "general",
    complete: async (request) =>
      request.systemPrompt?.startsWith("You check") === true
        ? {
            text: `{"contradiction":"${confirming(item) ? "yes" : "no"}"}`,
            model: "confirming-model",
          }
        : { text: JSON.stringify({ claims }), model: "extractor" },
  };
  const report = await runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      document: {
        revision: "a",
        text: `## Report\n\n${item.statements.map((entry) => entry.text).join("\n\n")}`,
        sections: ["Report"],
      },
    },
    { provider: general, decisionProvider: decider(deciding(item)) },
  );
  return report.issues;
}

/** How an issue is presented: its class, or `possible` when it has no view. */
export const classOf = (issue: ConsistencyIssue): string =>
  issue.comparison?.verdictClass ?? "possible";

const TIERS = ["direct", "second_model", "possible"] as const;
type Tier = (typeof TIERS)[number];

/** The strongest tier any issue for this case was presented with. */
function bestTier(issues: readonly ConsistencyIssue[]): Tier | undefined {
  return TIERS.find((tier) => issues.some((issue) => issue.verification?.tier === tier));
}

const percent = (part: number, whole: number): string =>
  whole === 0 ? "n/a" : `${Math.round((part / whole) * 100)}%`;

async function tierRows(label: string, deciding: Judgement): Promise<string[]> {
  const cases = [...POSITIVES, ...TRAPS];
  const tiers: (Tier | undefined)[] = [];
  for (const item of cases) tiers.push(bestTier(await reviewCase(item, deciding)));
  return TIERS.map((tier) => {
    const shown = cases.filter((_item, index) => tiers[index] === tier);
    const real = shown.filter((item) => item.conflicting).length;
    return `| ${label} | ${tier} | ${shown.length} | ${percent(real, shown.length)} | ${percent(real, POSITIVES.length)} |`;
  });
}

/** The end-to-end section of the checked-in benchmark report. */
export async function renderAccuracySection(): Promise<string> {
  const rows = [
    ...(await tierRows("faithful", faithful)),
    ...(await tierRows("over-eager", overEager)),
  ];
  return [
    "",
    "## Synthetic positives and traps, end to end",
    "",
    `${POSITIVES.length} real disagreements and ${TRAPS.length} look-alikes run through the whole engine`,
    "with scripted models. These are **synthetic** results, not live-model accuracy.",
    "Each case is counted once, at the strongest tier it was shown with.",
    "",
    "| Deciding model | Tier | Cases shown | Precision | Share of positives |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "Known miss: a plain contradiction carried only by negation is not raised, because",
    "comparison does not read claim polarity.",
    "",
  ].join("\n");
}
