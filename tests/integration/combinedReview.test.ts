/** The three real engines through the coordinator, with scripted models. */
import { describe, expect, it, vi } from "vitest";
import type { LlmProvider, LlmRequest } from "../../src/ai/providers/LlmProvider";
import { runCombined, type CombinedRunInput } from "../../src/analysis/combined/coordinator";
import { relatedFindings } from "../../src/analysis/combined/relatedFindings";
import type { AnyEngineRunner, CombinedContext } from "../../src/analysis/combined/types";
import { runConsistencyReview } from "../../src/analysis/consistency/indexedEngine";
import { documentOnlyPolicy } from "../../src/analysis/deterministic/documentOnlyPolicy";
import { buildStructure } from "../../src/analysis/structure";
import { runDeterministicReview } from "../../src/analysis/deterministic/deterministicReviewEngine";
import { runToneReview } from "../../src/analysis/tone/toneEngine";
import {
  createGovernanceProfile,
  EditorialPolicySchema,
} from "../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../src/core/domain/ResolvedPolicy";
import { createEmptyProfile } from "../../src/core/domain/StyleProfile";
import { buildStyleItems } from "../../src/taskpane/workspace/presenters/styleItems";
import { evidenceFor } from "../../src/taskpane/workspace/relatedEvidence";
import { POSITIVES } from "../fixtures/consistencyExpert/traps";
import { NO_PROFILE_CAPABILITIES } from "../fixtures/noProfileDocument";
import { createProfileReviewContext } from "../fixtures/profileReviewDocument";
import { makeStructureFixture } from "../helpers/structureFixture";
import { answerFor, scripted, sent } from "../unit/analysis/tone/model/scripted";
import { heading, paragraph, prose } from "../unit/analysis/tone/segment/segmentFixture";

const ODD = "The delay was unquestionably caused by the contractor alone.";
const SPELLING = "We organise the works. They organise the site. We organize the handover.";
const HEADINGS = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
const fixture = makeStructureFixture(
  HEADINGS.flatMap((title, index) => [
    heading(`h${index}`, title),
    paragraph(`p${index}`, index === 4 ? `${ODD} ${prose(150, "odd")}` : prose(150, `w${index}`)),
  ]),
);

const conflict = POSITIVES[0]!;

const base = documentOnlyPolicy();
const pinnedPolicy = resolveResolvedPolicy(base.profile, {
  ...base.governance,
  editorial: EditorialPolicySchema.parse({
    tone: { primary: "assertive" },
    explicitFields: ["tone"],
  }),
});

const context: CombinedContext = {
  revision: "r1",
  policy: pinnedPolicy,
  structure: {} as CombinedContext["structure"],
};

function toneModel(): LlmProvider & { requests: LlmRequest[] } {
  return scripted((call) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      return JSON.stringify({ results: [{ id: "c1", verdict: "confirmed" }] });
    }
    return answerFor(sent(call), (segment) => ({
      T5: segment.text.startsWith(ODD)
        ? { strength: "categorical", c: "high", q: [ODD] }
        : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
    }));
  });
}

function substanceModels() {
  const claims = conflict.statements.map((entry, index) => ({
    ...entry.claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: entry.text },
  }));
  const general = {
    name: "general",
    complete: vi.fn(async (request: LlmRequest) => ({
      text:
        request.systemPrompt?.startsWith("You check") === true
          ? `{"contradiction":"yes"}`
          : JSON.stringify({ claims }),
      model: "g",
    })),
  };
  const decision = {
    name: "decision",
    complete: vi.fn(async (request: LlmRequest) => {
      const asked = [...request.prompt.matchAll(/^Question (\S+) \((binary|choice)\):/gm)];
      const answers = asked.map((match) => ({
        questionId: match[1],
        answer: match[2] === "choice" ? "contradicts" : !/RECONCILES/.test(match[1] ?? ""),
        confidence: 0.95,
        reasoning: "scripted",
      }));
      return { text: JSON.stringify(answers), model: "d" };
    }),
  };
  return { general, decision };
}

const style = (): AnyEngineRunner => ({
  id: "style",
  run: () => {
    const profile = createEmptyProfile("Combined");
    return runDeterministicReview({
      context: createProfileReviewContext({
        profile,
        policy: createGovernanceProfile(profile),
        capabilities: NO_PROFILE_CAPABILITIES,
        text: SPELLING,
      }),
    });
  },
});

function tone(model: LlmProvider, consent = true, available = true): AnyEngineRunner {
  return {
    id: "tone",
    providers: { general: model },
    ...(available ? {} : { unavailable: "Not allowed yet." }),
    run: (captured, { providers, signal }) =>
      runToneReview(
        {
          toneReviewConsent: consent,
          allowUnredacted: true,
          scope: "full",
          overlay: { profile: true },
        },
        {
          document: fixture,
          revision: captured.revision,
          provider: providers.general as LlmProvider,
          model: "m",
          stageTimeoutMs: 1_000,
          now: () => 0,
          signal,
          resolvedPolicy: {
            semantic: captured.policy.semantic,
            editorial: captured.policy.governance.editorial,
          },
        },
      ),
  };
}

function substance(models: ReturnType<typeof substanceModels>, send = true): AnyEngineRunner {
  return {
    id: "substance",
    providers: models,
    run: (captured, { providers, signal }) =>
      runConsistencyReview(
        {
          consistencyConsent: true,
          allowUnredacted: send,
          document: {
            revision: captured.revision,
            text: `## Report\n\n${conflict.statements.map((entry) => entry.text).join("\n\n")}`,
            sections: ["Report"],
          },
        },
        {
          provider: providers.general as LlmProvider,
          decisionProvider: providers.decision as LlmProvider,
          signal,
        },
      ),
  };
}

const run = (runners: AnyEngineRunner[], extra: Partial<CombinedRunInput> = {}) =>
  runCombined({ context, runners, currentRevision: async () => "r1", ...extra });

describe("combined review", () => {
  it("reports each engine's own findings with provenance and no overall score", async () => {
    const result = await run([style(), tone(toneModel()), substance(substanceModels())]);

    const [styleRun, toneRun, substanceRun] = result.outcomes;
    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      "complete",
      "complete",
      "complete",
    ]);
    if (styleRun?.id !== "style" || toneRun?.id !== "tone" || substanceRun?.id !== "substance") {
      throw new Error("outcomes are out of order");
    }
    expect(toneRun.report?.issues.length).toBeGreaterThan(0);
    expect(substanceRun.report?.issues.length).toBeGreaterThan(0);
    expect(Object.values(toneRun.report?.baseline.perDimension ?? {})).toContain("governance_pin");
    expect(result.provenance).toMatchObject({
      documentRevision: "r1",
      profileId: base.profile.id,
      governanceId: base.governance.id,
    });
    expect(Object.keys(result).sort()).toEqual(["outcomes", "provenance"]);

    // Real style cards carry the family tag that related links depend on.
    const cards = buildStyleItems(styleRun.report!, {}).items;
    expect(evidenceFor(cards, () => undefined).flatMap((entry) => entry.tags)).toContain(
      "spelling",
    );
    const sameSentence = (tag: string) => ({
      engine: "substance" as const,
      itemId: tag,
      tags: [tag],
      passages: [{ excerpt: "We organise the works." }],
    });
    const links = relatedFindings(
      [...evidenceFor(cards, () => undefined), sameSentence("C1"), sameSentence("C2")],
      // The Style and structure readers share one paragraph id function.
      buildStructure(
        makeStructureFixture([paragraph(cards[0]!.passages[0]!.locator.nodeId!, SPELLING)]),
      ),
    );
    expect(links.map((link) => link.to.itemId)).toEqual(["C1"]);
  });

  it("leaves the others intact when Substance fails", async () => {
    const models = substanceModels();
    models.general.complete.mockRejectedValue(new Error("provider down"));
    models.decision.complete.mockRejectedValue(new Error("provider down"));
    const broken: AnyEngineRunner = {
      id: "substance",
      run: () => Promise.reject(new Error("provider down")),
    };

    const result = await run([style(), tone(toneModel()), broken]);

    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      "complete",
      "complete",
      "failed",
    ]);
  });

  it("makes no provider call without each engine's own consent and Send", async () => {
    const notAllowed = toneModel();
    const noConsent = toneModel();
    const models = substanceModels();

    const result = await run([tone(notAllowed, true, false), substance(models, false)]);
    const refused = await run([tone(noConsent, false)]);

    expect(result.outcomes[0]?.status).toBe("unavailable");
    expect(refused.outcomes[0]?.status).toBe("failed");
    expect(notAllowed.requests).toHaveLength(0);
    expect(noConsent.requests).toHaveLength(0);
    expect(models.general.complete).not.toHaveBeenCalled();
    expect(models.decision.complete).not.toHaveBeenCalled();
  });

  it("stops every engine on cancel", async () => {
    const abort = new AbortController();
    const hanging = scripted(() => {
      abort.abort();
      throw new DOMException("The operation was aborted.", "AbortError");
    });

    const result = await run([tone(hanging), substance(substanceModels())], {
      signal: abort.signal,
    });

    expect(result.outcomes.map((outcome) => outcome.status)).toEqual(["cancelled", "cancelled"]);
  });

  it("marks results stale when the document moved", async () => {
    const result = await run([style()], { currentRevision: async () => "r2" });

    expect(result.outcomes[0]?.status).toBe("stale");
  });
});
