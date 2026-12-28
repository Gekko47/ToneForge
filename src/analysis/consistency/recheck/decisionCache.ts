/**
 * Reuse model answers for statement pairs that have not changed (Batch 52).
 * Held in memory for one session; keys are hashes and nothing is persisted.
 */
import { createSessionCache, type SessionCache } from "../../../shared/utils/sessionCache";
import { hashText } from "../../../shared/utils/text";
import type { DecisionPlan } from "../contracts/plan";
import type {
  ConsistencyDecisionEvaluation,
  DecisionProviderMetadata,
} from "../decision/ConsistencyDecisionProvider";
import type { CompileOptions } from "../decision/systemOne/SystemOneCompiler";
import { MISSING_ANSWER } from "../decision/systemOne/SystemOneResponseMapper";

/** Change when the adjudication or confirmation prompts change. */
export const CONSISTENCY_DECISION_CACHE_VERSION = "decision-v5";
const MAX_ENTRIES = 1024;

type Answer = ConsistencyDecisionEvaluation["answers"][number];
export type CachedConfirmation = "corroborated" | "disagreed" | "unclear";

export interface DecisionCache {
  readonly answers: SessionCache<string, { answer: Answer; metadata: DecisionProviderMetadata }>;
  readonly confirmations: SessionCache<string, CachedConfirmation>;
  /** Which sentences stood in a relation (ADR-0189). */
  readonly relations: SessionCache<string, readonly number[]>;
  clear(): void;
}

export function createDecisionCache(): DecisionCache {
  const answers: DecisionCache["answers"] = createSessionCache({ maxEntries: MAX_ENTRIES });
  const confirmations: DecisionCache["confirmations"] = createSessionCache({
    maxEntries: MAX_ENTRIES,
  });
  const relations: DecisionCache["relations"] = createSessionCache({ maxEntries: MAX_ENTRIES });
  return {
    answers,
    confirmations,
    relations,
    clear: () => {
      answers.clear();
      confirmations.clear();
      relations.clear();
    },
  };
}

/** Identifiers differ from run to run; what was said does not. */
const VOLATILE_KEYS = new Set(["claimId", "candidateId", "anchorId", "evidenceAnchorIds"]);

function contentOf(value: unknown): string {
  return JSON.stringify(value ?? null, (key, entry: unknown) =>
    VOLATILE_KEYS.has(key) ? undefined : entry,
  );
}

export interface DecisionIdentity {
  readonly provider: string;
  readonly model: string;
}

function questionKey(
  plan: DecisionPlan,
  question: DecisionPlan["questions"][number],
  identity: DecisionIdentity,
): string {
  const { id, subjectId, ...asked } = question;
  return hashText(
    contentOf({
      version: CONSISTENCY_DECISION_CACHE_VERSION,
      identity,
      raw: plan.allowUnredacted,
      asked,
      suffix: id.slice(subjectId.length),
      state: plan.projectedStates.find((state) => state.candidateId === subjectId),
      context: (plan.expandedContext ?? [])
        .filter((entry) => entry.candidateId === subjectId)
        .map((entry) => [entry.kind, entry.content]),
    }),
  );
}

interface Evaluator {
  evaluate(
    plan: DecisionPlan,
    signal?: AbortSignal,
    options?: CompileOptions,
  ): Promise<ConsistencyDecisionEvaluation>;
}

/** Ask only the questions whose statements or context are new. */
export function cachedDecisions(
  inner: Evaluator,
  cache: DecisionCache | undefined,
  identity: DecisionIdentity,
): Evaluator {
  if (cache === undefined) return inner;
  return {
    async evaluate(plan, signal, options) {
      const keys = new Map(plan.questions.map((q) => [q.id, questionKey(plan, q, identity)]));
      const reused: Answer[] = [];
      let metadata: DecisionProviderMetadata | undefined;
      const unasked = plan.questions.filter((question) => {
        const hit = cache.answers.get(keys.get(question.id) ?? "");
        if (hit === undefined) return true;
        reused.push({ ...hit.answer, question: question.id });
        metadata = hit.metadata;
        return false;
      });
      if (unasked.length === 0 && metadata !== undefined) {
        return { answers: reused, providerMetadata: metadata };
      }
      const asked = new Set(unasked.map((question) => question.subjectId));
      const fresh = await inner.evaluate(
        {
          ...plan,
          questions: unasked,
          projectedStates: plan.projectedStates.filter((state) => asked.has(state.candidateId)),
        },
        signal,
        options,
      );
      fresh.answers.forEach((answer) => {
        const key = keys.get(answer.question);
        // A question the reply never reached is asked again next time.
        if (key !== undefined && answer.reasoning !== MISSING_ANSWER) {
          cache.answers.set(key, { answer, metadata: fresh.providerMetadata });
        }
      });
      return {
        answers: [...reused, ...fresh.answers],
        providerMetadata: fresh.providerMetadata,
      };
    },
  };
}
