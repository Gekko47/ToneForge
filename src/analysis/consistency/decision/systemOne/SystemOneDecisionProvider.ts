/**
 * System One decision provider (R5, original §20).
 *
 * Adapts the configured LLM provider to the ConsistencyDecisionProvider
 * interface. Uses the SystemOneCompiler and SystemOneResponseMapper to
 * translate between the typed DecisionPlan and the model's native format.
 */

import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "@/ai/providers/LlmProvider";
import { requestTimeoutMs } from "@/ai/providers/requestTimeout";
import { looksTruncated } from "@/ai/providers/truncation";
import { consistencyDebugLog } from "../../debugLog";
import type {
  ConsistencyDecisionProvider,
  ConsistencyDecisionEvaluation,
  DecisionProviderMetadata,
} from "../ConsistencyDecisionProvider";
import type { DecisionPlan } from "@/analysis/consistency/contracts/plan";
import {
  SystemOneCompiler,
  type CompileOptions,
} from "@/analysis/consistency/decision/systemOne/SystemOneCompiler";
import { SystemOneResponseMapper } from "@/analysis/consistency/decision/systemOne/SystemOneResponseMapper";
import { QUESTION_SET_VERSION } from "@/analysis/consistency/decision/questionRegistry";
import { runPool } from "../../../../shared/utils/boundedPool";
import { CONSISTENCY_DECISION_CONCURRENCY } from "../../constants";
import { planHalves, planParts } from "./planParts";
import { startWithProviderCall } from "../../../../shared/utils/providerCallScheduler";

/** System One decision provider implementation. */
export class SystemOneDecisionProvider implements ConsistencyDecisionProvider {
  readonly name = "system-one";

  constructor(
    private readonly provider: LlmProvider,
    private readonly compiler: SystemOneCompiler = new SystemOneCompiler(),
    private readonly mapper: SystemOneResponseMapper = new SystemOneResponseMapper(),
    private readonly fixedTimeoutMs?: number,
  ) {}

  /**
   * Ask the plan's questions, about ten to a request.
   *
   * A request that keeps failing loses only its own questions: they are left
   * out of the answers, so the engine counts them as unresolved. The evaluation
   * fails when no request was answered.
   */
  async evaluate(
    plan: DecisionPlan,
    signal?: AbortSignal,
    options: CompileOptions = { includeRawText: false },
  ): Promise<ConsistencyDecisionEvaluation> {
    if (options.includeRawText !== true) this.compiler.compile(plan, options);
    let firstFailure: unknown;
    const replies = await runPool(
      planParts(plan).map((part) => async (poolSignal: AbortSignal) => {
        try {
          return await this.askInHalvesIfCut(part, poolSignal, options);
        } catch (error: unknown) {
          if (poolSignal.aborted || !(error instanceof LlmError && error.retryable)) throw error;
          firstFailure ??= error;
          return [];
        }
      }),
      {
        concurrency: CONSISTENCY_DECISION_CONCURRENCY,
        ...(signal === undefined ? {} : { signal }),
      },
    ).catch((error: unknown): never => {
      if (signal?.aborted === true) throw this.cancelled();
      throw error;
    });
    const evaluations = replies.flat();
    const [first] = evaluations;
    if (first === undefined) throw firstFailure ?? new Error("The decision plan held no questions");
    const total = (count: (metadata: DecisionProviderMetadata) => number): number =>
      evaluations.reduce((sum, reply) => sum + count(reply.providerMetadata), 0);
    return {
      answers: evaluations.flatMap((reply) => reply.answers),
      providerMetadata: {
        ...first.providerMetadata,
        latencyMs: total((metadata) => metadata.latencyMs),
        tokensIn: total((metadata) => metadata.tokensIn),
        tokensOut: total((metadata) => metadata.tokensOut),
        parseFailed: evaluations.some((reply) => reply.providerMetadata.parseFailed === true),
      },
    };
  }

  private cancelled(): LlmError {
    return new LlmError("Decision adjudication cancelled by caller", this.provider.name, false);
  }

  /** Ask once; when the reply was cut off, ask each half once instead. */
  private async askInHalvesIfCut(
    plan: DecisionPlan,
    signal: AbortSignal,
    options: CompileOptions,
  ): Promise<ConsistencyDecisionEvaluation[]> {
    const whole = await this.ask(plan, signal, options);
    const halves = whole.cutOff ? planHalves(plan) : [];
    if (halves.length === 0) return [whole.evaluation];
    const replies: ConsistencyDecisionEvaluation[] = [];
    await halves.reduce(async (previous, half) => {
      await previous;
      replies.push((await this.ask(half, signal, options)).evaluation);
    }, Promise.resolve());
    return replies;
  }

  private async ask(
    plan: DecisionPlan,
    signal: AbortSignal | undefined,
    options: CompileOptions,
  ): Promise<{ evaluation: ConsistencyDecisionEvaluation; cutOff: boolean }> {
    const startTime = Date.now();

    // Compile the plan into a model request behind the includeRawText gate.
    const request = this.compiler.compile(plan, options);
    const timeoutMs = this.fixedTimeoutMs ?? requestTimeoutMs(request.prompt.length);

    // One internal controller links the timeout and the caller signal to the
    // in-flight provider request, so a timeout actually cancels it.
    const controller = new AbortController();
    let timedOut = false;

    const llmRequest: LlmRequest = {
      prompt: request.prompt,
      systemPrompt: request.systemPrompt,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      signal: controller.signal,
    };
    consistencyDebugLog("decision-request", {
      provider: this.provider.name,
      questionCount: plan.questions.length,
      timeoutMs,
      signalAborted: signal?.aborted === true,
    });
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      startWithProviderCall(this.provider, llmRequest, () => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          controller.abort(new Error(`Decision provider timed out after ${timeoutMs}ms`));
          reject(
            new LlmError(
              `Decision provider timed out after ${timeoutMs}ms`,
              this.provider.name,
              true,
            ),
          );
        }, timeoutMs);
      });
    });

    let rejectCaller: ((reason: unknown) => void) | undefined;
    const callerAbort = new Promise<never>((_, reject) => {
      rejectCaller = reject;
    });
    const onCallerAbort = (): void => {
      controller.abort(signal?.reason);
      rejectCaller?.(this.cancelled());
    };
    if (signal !== undefined) {
      if (signal.aborted) {
        onCallerAbort();
      } else {
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }
    }

    let response: LlmResponse;
    try {
      response = await Promise.race([this.provider.complete(llmRequest), timeout, callerAbort]);
    } catch (err) {
      if (signal?.aborted === true) {
        throw this.cancelled();
      }
      if (timedOut) {
        throw new LlmError(
          `Decision provider timed out after ${timeoutMs}ms`,
          this.provider.name,
          true,
        );
      }
      throw err;
    } finally {
      // Clear the timer and the caller listener whether the provider won or
      // the timeout/cancel fired, so nothing is left behind.
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      if (signal !== undefined) {
        signal.removeEventListener("abort", onCallerAbort);
      }
    }

    // Map the response back to typed answers. The mapper records whether the
    // output was unreadable, which is a different failure from a partial answer.
    const answers = this.mapper.map(response, plan);
    consistencyDebugLog("decision-response", {
      provider: this.provider.name,
      responseChars: response.text.length,
      model: response.model,
      usage: response.usage,
      parseFailed: this.mapper.parseFailed,
      latencyMs: Date.now() - startTime,
    });

    const latencyMs = Date.now() - startTime;

    const metadata: DecisionProviderMetadata = {
      provider: this.provider.name,
      model: response.model,
      questionSetVersion: QUESTION_SET_VERSION,
      latencyMs,
      tokensIn: response.usage?.inputTokens ?? 0,
      tokensOut: response.usage?.outputTokens ?? 0,
      parseFailed: this.mapper.parseFailed,
    };

    return {
      evaluation: { answers, providerMetadata: metadata },
      cutOff: looksTruncated(response, request.maxTokens),
    };
  }
}
