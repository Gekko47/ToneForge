import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
} from "../../../../../src/ai/providers/LlmProvider";
import type { ToneSegment } from "../../../../../src/analysis/tone/segment/segmenter";
import { prose } from "../segment/segmentFixture";

export interface SentSegment {
  readonly id: string;
  readonly text: string;
  readonly quoted: number[][];
}

/** The segments a prompt carried. */
export function sent(request: LlmRequest): SentSegment[] {
  return JSON.parse(request.prompt.split("\n")[1] ?? "[]") as SentSegment[];
}

export function answerFor(
  segments: readonly SentSegment[],
  d: (segment: SentSegment) => Record<string, unknown>,
): string {
  return JSON.stringify({ segments: segments.map((entry) => ({ id: entry.id, d: d(entry) })) });
}

export function scripted(
  respond: (request: LlmRequest, call: number) => Promise<LlmResponse | string> | string,
): LlmProvider & { readonly requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  return {
    name: "scripted",
    requests,
    async complete(request: LlmRequest): Promise<LlmResponse> {
      requests.push(request);
      const result = await respond(request, requests.length);
      return typeof result === "string" ? { text: result, model: "m" } : result;
    },
  };
}

export function toneSegment(id: string, text = `${id} ${prose(60)}`): ToneSegment {
  return {
    segmentId: id,
    textHash: `hash-${id}-${text.length}`,
    sectionId: "section",
    text,
    wordCount: 61,
    maskedRanges: [],
    parts: [],
  };
}
