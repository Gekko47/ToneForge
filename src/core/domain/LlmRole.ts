/**
 * LLM role bindings — the separation between the general LLM and the
 * consistency decision LLM.
 *
 * The general LLM performs semantic review and consistency extraction. The
 * consistency decision LLM adjudicates bounded ambiguity that the deterministic
 * engine cannot resolve. These are distinct responsibilities with distinct
 * prompts, distinct context, and distinct failure semantics, so they are bound
 * separately even when they happen to share a provider.
 *
 * A binding is a **reference** to a persisted `ProviderConnection` plus the
 * model to use for that role. It never holds a credential: the credential lives
 * in the gateway's in-memory token store, keyed by the opaque `connectionId`.
 *
 * `reuseGeneral` is the owner-sanctioned toggle: when true, the decision role
 * reuses the general connection's credential but sends a different model. This
 * works for any auth mode because the model is a per-request parameter, not a
 * property of the credential.
 *
 * Boundary rule: this module imports only `zod`. It is Office-free, AI-free,
 * and UI-free (see docs/architecture.md and ADR-0052).
 */

import { z } from "zod";

/**
 * The two LLM responsibilities the add-in distinguishes.
 *
 * - `general`: semantic review and consistency extraction.
 * - `consistency_decision`: bounded-ambiguity adjudication of structured claims.
 */
export const LlmRoleSchema = z.enum(["general", "consistency_decision"]);
export type LlmRole = z.infer<typeof LlmRoleSchema>;

/**
 * What a role is used for. Recorded on the binding for diagnostics and for
 * the troubleshooting surface; never used to switch behaviour.
 */
export const LlmPurposeSchema = z.enum([
  "semantic_review",
  "consistency_extraction",
  "consistency_decision",
]);
export type LlmPurpose = z.infer<typeof LlmPurposeSchema>;

/**
 * The default purpose for each role, used when a binding omits `purpose`.
 */
export const DEFAULT_ROLE_PURPOSE: Record<LlmRole, LlmPurpose> = {
  general: "consistency_extraction",
  consistency_decision: "consistency_decision",
};

/**
 * OpenRouter's short name for a company that runs a model, such as `google-vertex/global`.
 *
 * Too short to hold a key, and one that starts like a key is refused.
 */
export const ModelHostSchema = z.string().regex(/^(?!sk-)[a-z0-9][a-z0-9._/-]{0,59}$/i);

/**
 * A binding from an LLM role to a persisted connection and model.
 *
 * `connectionId` references an entry in `PersistedState.providerConnections`
 * (keyed by connection id). `provider` is denormalized from that record so the
 * binding can be validated and rendered without a second lookup, and so a
 * stale binding (connection deleted) is detectable.
 */
export const LlmRoleBindingSchema = z.object({
  role: LlmRoleSchema,
  provider: z.enum(["openai", "anthropic", "openrouter", "mock"]),
  connectionId: z.string().trim().min(1).max(200),
  selectedModel: z.string().trim().min(1).max(200).optional(),
  /** Set when the model answers only typed questions. Such a model has its own route. */
  modelKind: z.literal("decisions").optional(),
  /** The one company OpenRouter may send the text to. Absent: OpenRouter chooses. */
  modelHost: ModelHostSchema.optional(),
  purpose: LlmPurposeSchema.optional(),
  /**
   * When true, the decision role reuses the general connection's credential
   * with a different model. Only meaningful for `consistency_decision`.
   */
  reuseGeneral: z.boolean().default(false),
});
export type LlmRoleBinding = z.infer<typeof LlmRoleBindingSchema>;

/**
 * The complete set of role bindings. Each role is optional: an unbound role
 * means that responsibility has no LLM available and must report itself as
 * unconfigured rather than silently borrowing another role's connection.
 */
export const LlmRoleBindingsSchema = z.object({
  general: LlmRoleBindingSchema.optional(),
  consistency_decision: LlmRoleBindingSchema.optional(),
});
export type LlmRoleBindings = z.infer<typeof LlmRoleBindingsSchema>;

/**
 * What happens when the consistency decision LLM is unavailable.
 *
 * - `unresolved` (default): adjudicated candidates are reported as unresolved.
 *   The deterministic engine still produces its provable outcomes; the
 *   ambiguous residue is surfaced honestly.
 * - `general_model`: the general LLM is asked to adjudicate. This is a
 *   degraded mode — the general model was not prompted for adjudication — and
 *   is only offered when the general connection is independently configured.
 */
export const DecisionFallbackPolicySchema = z.enum(["unresolved", "general_model"]);
export type DecisionFallbackPolicy = z.infer<typeof DecisionFallbackPolicySchema>;

/** Empty bindings used before the user configures any role. */
export function createEmptyRoleBindings(): LlmRoleBindings {
  return LlmRoleBindingsSchema.parse({});
}

/**
 * Whether a binding references a connection that exists and is ready.
 *
 * A binding whose connection is missing, disconnected, or in a non-ready
 * status is not configured: the role has no usable LLM.
 */
export function isBindingUsable(
  binding: LlmRoleBinding | undefined,
  connections: Readonly<Record<string, { status: string }>>,
): boolean {
  if (!binding) return false;
  const connection = connections[binding.connectionId];
  if (!connection) return false;
  return connection.status === "connected";
}

/**
 * String fields on the binding that are known to be non-secret identifiers.
 *
 * `connectionId` is an opaque service-issued reference, `selectedModel` is a model
 * identifier and `modelHost` a company's short name. None can hold a credential. Any OTHER string field is
 * treated as potentially secret and fails the reflection test.
 */
const KNOWN_SAFE_STRING_FIELDS = new Set(["connectionId", "selectedModel", "modelHost"]);

/**
 * Peel wrappers that do not change whether a schema can hold a secret.
 *
 * `.optional()`, `.default()`, `.nullable()`, `.readonly()`, `.catch()`,
 * `.brand()`, `ZodEffects` (`.refine()`/`.transform()`) and `.lazy()` all wrap
 * another schema; the reflection guard has to see through them or a refined or
 * branded string slips past.
 */
function unwrapSchema(schema: z.ZodTypeAny): z.ZodTypeAny {
  let current = schema;
  const seen = new Set<z.ZodTypeAny>();
  while (!seen.has(current)) {
    seen.add(current);
    if (
      current instanceof z.ZodOptional ||
      current instanceof z.ZodDefault ||
      current instanceof z.ZodNullable ||
      current instanceof z.ZodReadonly ||
      current instanceof z.ZodCatch
    ) {
      current = (current._def as unknown as { innerType: z.ZodTypeAny }).innerType;
      continue;
    }
    if (current instanceof z.ZodBranded) {
      current = (current._def as unknown as { type: z.ZodTypeAny }).type;
      continue;
    }
    if (current instanceof z.ZodEffects) {
      current = (current._def as unknown as { schema: z.ZodTypeAny }).schema;
      continue;
    }
    if (current instanceof z.ZodLazy) {
      current = (current._def as unknown as { getter: () => z.ZodTypeAny }).getter();
      continue;
    }
    break;
  }
  return current;
}

/** Unwrap the transparent wrappers allowed around an allowlisted string field. */
export function isPlainStringSchema(schema: z.ZodTypeAny): boolean {
  let current = schema;
  while (
    current instanceof z.ZodOptional ||
    current instanceof z.ZodDefault ||
    current instanceof z.ZodNullable
  ) {
    current = (current._def as unknown as { innerType: z.ZodTypeAny }).innerType;
  }
  return current instanceof z.ZodString;
}

/**
 * Whether a schema could hold a credential: a string leaf, once wrappers are
 * unwrapped, including a record of strings and any union option that can hold
 * one.
 *
 * A string field wrapped in `.optional()`, `.default()`, `.nullable()`,
 * `ZodEffects` (`.refine()`/`.transform()`), `.readonly()`, `.catch()`,
 * `.brand()` or `.lazy()` is still a string field, so every transparent wrapper
 * must be peeled before the check. Records and unions are searched because
 * either can carry a secret under a field name that is otherwise harmless.
 */
export function schemaCouldHoldSecret(
  schema: z.ZodTypeAny,
  seen: Set<z.ZodTypeAny> = new Set(),
): boolean {
  const current = unwrapSchema(schema);
  if (seen.has(current)) return false;
  seen.add(current);
  if (current instanceof z.ZodString) return true;
  if (
    current instanceof z.ZodNumber ||
    current instanceof z.ZodBigInt ||
    current instanceof z.ZodBoolean ||
    current instanceof z.ZodDate ||
    current instanceof z.ZodSymbol ||
    current instanceof z.ZodUndefined ||
    current instanceof z.ZodNull ||
    current instanceof z.ZodNever ||
    current instanceof z.ZodVoid ||
    current instanceof z.ZodLiteral ||
    current instanceof z.ZodEnum ||
    current instanceof z.ZodNativeEnum
  ) {
    return false;
  }
  if (current instanceof z.ZodRecord) {
    return schemaCouldHoldSecret(
      (current._def as unknown as { valueType: z.ZodTypeAny }).valueType,
      seen,
    );
  }
  if (current instanceof z.ZodUnion) {
    return (current._def as unknown as { options: z.ZodTypeAny[] }).options.some((option) =>
      schemaCouldHoldSecret(option, seen),
    );
  }
  if (current instanceof z.ZodDiscriminatedUnion) {
    const options =
      (current._def as unknown as { options?: z.ZodTypeAny[] }).options ??
      (current as unknown as { options?: z.ZodTypeAny[] }).options ??
      [];
    return options.some((option) => schemaCouldHoldSecret(option, seen));
  }
  if (current instanceof z.ZodArray) {
    return schemaCouldHoldSecret((current._def as unknown as { type: z.ZodTypeAny }).type, seen);
  }
  if (current instanceof z.ZodObject) {
    return Object.values(current.shape as Record<string, z.ZodTypeAny>).some((child) =>
      schemaCouldHoldSecret(child, seen),
    );
  }
  if (current instanceof z.ZodIntersection) {
    const def = current._def as unknown as { left: z.ZodTypeAny; right: z.ZodTypeAny };
    return schemaCouldHoldSecret(def.left, seen) || schemaCouldHoldSecret(def.right, seen);
  }
  if (current instanceof z.ZodTuple) {
    const items = (current._def as unknown as { items: z.ZodTypeAny[] }).items;
    return items.some((item) => schemaCouldHoldSecret(item, seen));
  }
  if (current instanceof z.ZodMap) {
    const def = current._def as unknown as { keyType: z.ZodTypeAny; valueType: z.ZodTypeAny };
    return schemaCouldHoldSecret(def.keyType, seen) || schemaCouldHoldSecret(def.valueType, seen);
  }
  if (current instanceof z.ZodSet) {
    return schemaCouldHoldSecret(
      (current._def as unknown as { valueType: z.ZodTypeAny }).valueType,
      seen,
    );
  }
  if (current instanceof z.ZodPipeline) {
    const def = current._def as unknown as { in: z.ZodTypeAny; out: z.ZodTypeAny };
    return schemaCouldHoldSecret(def.in, seen) || schemaCouldHoldSecret(def.out, seen);
  }
  if (current instanceof z.ZodPromise) {
    return schemaCouldHoldSecret((current._def as unknown as { type: z.ZodTypeAny }).type, seen);
  }
  /*
   * Fail closed. `ZodAny`, `ZodUnknown`, and any composite this guard does not
   * understand could hold a credential, so an unrecognised schema is treated as
   * secret-capable rather than as secret-free.
   */
  return true;
}

export interface RoleSecretGuardSchemas {
  binding?: z.ZodTypeAny;
  bindings?: z.ZodTypeAny;
  fallbackPolicy?: z.ZodTypeAny;
}

/**
 * Reflection test: the binding, bindings, and fallback-policy schemas have no
 * field capable of holding a credential.
 *
 * Mirrors the `ProviderConnection` credential test. A future field that could
 * hold a secret would fail here rather than silently persisting one. A name in
 * `KNOWN_SAFE_STRING_FIELDS` is allowlisted only when its schema is still a
 * plain string — replacing it with a refined string, record or other shape that
 * could carry a secret is caught rather than trusted by name. The top-level
 * bindings shape is inspected too, so a new top-level field is not exempt just
 * because it is not inside a single binding; existing role entries are allowed
 * only when they are the validated binding schema itself.
 */
export function assertRoleSchemasAreSecretFree(schemas: RoleSecretGuardSchemas = {}): void {
  const bindingSchema = schemas.binding ?? LlmRoleBindingSchema;
  if (!(bindingSchema instanceof z.ZodObject)) {
    throw new Error("LlmRoleBindingSchema must be an object schema");
  }
  const bindingShape = bindingSchema.shape as Record<string, z.ZodTypeAny>;
  for (const key of Object.keys(bindingShape)) {
    const value = bindingShape[key];
    if (value === undefined) continue;
    if (KNOWN_SAFE_STRING_FIELDS.has(key) && isPlainStringSchema(value)) continue;
    if (schemaCouldHoldSecret(value)) {
      throw new Error(`LlmRoleBinding.${key} could hold a secret`);
    }
  }

  const bindingsSchema = schemas.bindings ?? LlmRoleBindingsSchema;
  if (!(bindingsSchema instanceof z.ZodObject)) {
    throw new Error("LlmRoleBindingsSchema must be an object schema");
  }
  const bindingsShape = bindingsSchema.shape as Record<string, z.ZodTypeAny>;
  for (const key of Object.keys(bindingsShape)) {
    const value = bindingsShape[key];
    if (value === undefined) continue;
    if (unwrapSchema(value) === bindingSchema) continue;
    if (schemaCouldHoldSecret(value)) {
      throw new Error(`LlmRoleBindings.${key} could hold a secret`);
    }
  }

  const fallbackPolicy = schemas.fallbackPolicy ?? DecisionFallbackPolicySchema;
  if (schemaCouldHoldSecret(fallbackPolicy)) {
    throw new Error("DecisionFallbackPolicySchema could hold a secret");
  }
}
