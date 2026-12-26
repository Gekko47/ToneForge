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

  async evaluate(
    plan: DecisionPlan,
    signal?: AbortSignal,
    options: CompileOptions = { includeRawText: false },
  ): Promise<ConsistencyDecisionEvaluation> {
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
      rejectCaller?.(
        new LlmError("Decision adjudication cancelled by caller", this.provider.name, false),
      );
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
        throw new LlmError("Decision adjudication cancelled by caller", this.provider.name, false);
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
      answers,
      providerMetadata: metadata,
    };
  }
}
