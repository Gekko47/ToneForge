/**
 * Read what the gateway says about models. The gateway's answer is untrusted
 * input, so it is parsed here, and a bad one is described rather than guessed at.
 */
import { z } from "zod";
import { ModelHostSchema } from "../../core/domain/LlmRole";
import {
  ModelCatalogSchema,
  type ModelCatalog,
  type ProviderConnection,
} from "../../core/domain/ProviderConnection";

/** Schema for a gateway-issued model catalog response. */
const GatewayModelCatalogResponseSchema = z.object({
  connectionId: z.string().trim().min(1),
  fetchedAt: z.string().trim().min(1),
  expiresAt: z.string().trim().min(1).optional(),
  models: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        displayName: z.string().trim().min(1).optional(),
        description: z.string().trim().min(1).optional(),
        contextWindow: z.number().int().nonnegative().nullish(),
        inputModalities: z.array(z.string().trim().min(1)).optional(),
        outputModalities: z.array(z.string().trim().min(1)).optional(),
        supportsStructuredOutput: z.boolean().optional(),
        supportsTools: z.boolean().optional(),
        supportsReasoning: z.boolean().optional(),
        deprecated: z.boolean().optional(),
      }),
    )
    .default([]),
});

export function readGatewayCatalog(
  body: unknown,
  connection: ProviderConnection,
): { readonly catalog: ModelCatalog } | { readonly problem: string } {
  const parsed = GatewayModelCatalogResponseSchema.safeParse(body);
  if (!parsed.success) return { problem: "Gateway returned an unreadable model catalog" };
  // The catalog is bound to the connection that produced it. A response for
  // a different connection is refused rather than silently accepted.
  if (parsed.data.connectionId !== connection.connectionId) {
    return { problem: "Model catalog does not belong to the requested connection" };
  }
  const result = ModelCatalogSchema.safeParse({
    provider: connection.provider,
    connectionId: parsed.data.connectionId,
    fetchedAt: parsed.data.fetchedAt,
    expiresAt: parsed.data.expiresAt,
    models: parsed.data.models.map((model) => ({
      id: model.id,
      // A provider that omits a display name still yields a usable label.
      displayName: model.displayName ?? model.id,
      description: model.description ?? "",
      contextWindow: model.contextWindow ?? null,
      inputModalities: model.inputModalities ?? [],
      outputModalities: model.outputModalities ?? [],
      supportsStructuredOutput: model.supportsStructuredOutput ?? false,
      supportsTools: model.supportsTools ?? false,
      supportsReasoning: model.supportsReasoning ?? false,
      deprecated: model.deprecated ?? false,
    })),
  });
  return result.success
    ? { catalog: result.data }
    : { problem: "Gateway model catalog failed validation" };
}

/** A company that runs a model, by the short name a request may choose. */
export interface ModelHost {
  readonly id: string;
  readonly name: string;
}

const HostListSchema = z.object({
  model: z.string(),
  hosts: z.array(z.object({ id: z.string(), name: z.string().trim().min(1) })),
});

/**
 * The companies for this model, or nothing when the answer cannot be read.
 *
 * One whose short name could not be saved is left out, so that choosing it can
 * never cost the author the rest of the connection.
 */
export function readModelHosts(body: unknown, model: string): ModelHost[] | undefined {
  const parsed = HostListSchema.safeParse(body);
  if (!parsed.success || parsed.data.model !== model) return undefined;
  return parsed.data.hosts.filter((host) => ModelHostSchema.safeParse(host.id).success);
}
