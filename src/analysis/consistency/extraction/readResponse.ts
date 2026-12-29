/**
 * Read one extraction response, claim by claim.
 *
 * The response is untrusted model output. A field the model filled with `null`
 * is a field it left out, and a party named without an id is known by its name:
 * model ids never leave their section, so nothing is lost. A claim that still does not match is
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
import { readForgivingly } from "./repairShape";

export type ReadExtraction =
  | { ok: true; response: ExtractionResponse; refusedClaims: readonly string[] }
  | { ok: false; reason: string };

const EnvelopeSchema = z.object({
  claims: z.array(z.unknown()),
  sectionPromise: z.unknown().optional(),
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

const PARTY_KEYS: ReadonlySet<string> = new Set(["speaker", "attributedTo", "owner", "party"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** An empty party says nothing, so it is left out like any other empty field. */
function readParty(party: Record<string, unknown>): Record<string, unknown> | undefined {
  const said = (key: string): string | undefined => {
    const text = party[key];
    return typeof text === "string" && text.trim() !== "" ? text : undefined;
  };
  // Named only by a role, as in "the Expert", the role is the name.
  const name = said("name") ?? said("role");
  if (said("id") !== undefined) return party;
  if (name !== undefined) return { ...party, id: name, name };
  return Object.keys(party).length === 0 ? undefined : party;
}

/**
 * A figure given as text is read as the number it is. Any other text there is left out, and
 * the figure is read from the document's own words. A date is not a quantity, so it is dropped.
 */
function readFigure(figure: unknown): unknown[] {
  if (!isRecord(figure) || typeof figure["normalized"] !== "string") return [figure];
  const { normalized, ...rest } = figure;
  const text = (normalized as string).trim();
  if (/^\d{4}-\d{2}(?:-\d{2})?/.test(text)) return [];
  const number = /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : undefined;
  return [number === undefined ? rest : { ...rest, normalized: number }];
}

/** Forgive the shapes a model slips into that leave no doubt about what it meant. */
function withoutSlips(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSlips);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]): [string, unknown][] => {
      if (key === "values" && Array.isArray(entry)) return [[key, entry.flatMap(readFigure)]];
      const read = withoutSlips(entry);
      if (!PARTY_KEYS.has(key) || !isRecord(read)) return [[key, read]];
      const party = readParty(read);
      return party === undefined ? [] : [[key, party]];
    }),
  );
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
    const parsed = readForgivingly(RawExtractedClaimSchema, withoutSlips(withoutNulls(item)));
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
