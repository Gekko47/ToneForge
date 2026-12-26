/**
 * Read one extraction response, claim by claim.
 *
 * The response is untrusted model output. A field the model filled with `null`
 * is a field it left out. A claim that still does not match the schema is
 * refused and counted, and the claims beside it are kept: one bad item must not
 * hide the rest of its section.
 */
import { z } from "zod";
import { parseModelJson } from "../../../ai/providers/modelJson";
import {
  ExtractionResponseSchema,
  RawEvidenceSchema,
  RawExtractedClaimSchema,
  type ExtractionResponse,
  type RawExtractedClaim,
} from "./prompt";

export type ReadExtraction =
  | { ok: true; response: ExtractionResponse; refusedClaims: readonly string[] }
  | { ok: false; reason: string };

const EnvelopeSchema = z.object({
  claims: z.array(z.unknown()),
  sectionPromise: z.unknown(),
  questions: z.array(z.unknown()).nullish().catch(null),
});

/** The same value with every `null` property and array item left out. */
function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((entry) => entry !== null).map(withoutNulls);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== null)
        .map(([key, entry]) => [key, withoutNulls(entry)]),
    );
  }
  return value;
}

/** Name the first offending field, so the refusal is diagnosable on its own. */
function firstIssue(error: z.ZodError): string {
  const issue = error.issues.at(0);
  return issue === undefined
    ? "no issues were reported"
    : `${issue.path.join(".")}: ${issue.message}`;
}

/** Say why a response with no readable claims array was refused. */
function envelopeRefusal(text: string): string {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return `the response was not valid JSON: ${(error as Error).message}`;
  }
  const parsed = EnvelopeSchema.safeParse(json);
  const detail = parsed.success ? "no issues were reported" : firstIssue(parsed.error);
  return `the response did not match the extraction schema: ${detail}`;
}

export function readExtractionResponse(text: string): ReadExtraction {
  const envelope = parseModelJson(text, EnvelopeSchema);
  if (envelope === null) return { ok: false, reason: envelopeRefusal(text) };

  const claims: RawExtractedClaim[] = [];
  const refusedClaims: string[] = [];
  envelope.claims.forEach((item) => {
    const parsed = RawExtractedClaimSchema.safeParse(withoutNulls(item));
    if (parsed.success) claims.push(parsed.data);
    else refusedClaims.push(firstIssue(parsed.error));
  });
  const [refusal] = refusedClaims;
  if (claims.length === 0 && refusal !== undefined) {
    return {
      ok: false,
      reason: `the response did not match the extraction schema: ${refusal}`,
    };
  }
  const promise = ExtractionResponseSchema.shape.sectionPromise.safeParse(envelope.sectionPromise);
  const questions = (envelope.questions ?? []).flatMap((item) => {
    const quote = RawEvidenceSchema.safeParse(item);
    return quote.success ? [quote.data] : [];
  });
  return {
    ok: true,
    response: {
      claims,
      ...(questions.length === 0 ? {} : { questions }),
      ...(promise.success && promise.data !== undefined ? { sectionPromise: promise.data } : {}),
    },
    refusedClaims,
  };
}
