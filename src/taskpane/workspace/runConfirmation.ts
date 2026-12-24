/**
 * The transient run confirmation (ADR-0163, §3.4).
 *
 * Only the Send handler mints one. The object is opaque to the rest of the UI:
 * its fields are readonly and the brand property is not enumerable, so a run
 * cannot manufacture a confirmation by spreading a plain object. It is not
 * persisted, not logged and not sent to a provider.
 */
import { z } from "zod";

const RunConfirmationInputSchema = z
  .object({
    runId: z.union([z.string().trim().min(1), z.number().int().nonnegative()]),
    revision: z.string().trim().min(1),
    provider: z.string().trim().min(1),
    model: z.string().trim(),
    scopeHash: z.string().trim().min(1),
    /** The engines this one Send covers. */
    engines: z.array(z.enum(["tone", "substance"])).min(1),
  })
  .strict();

export type RunConfirmationInput = z.input<typeof RunConfirmationInputSchema>;

const RUN_CONFIRMATION_BRAND: unique symbol = Symbol("ToneForge.RunConfirmation");

/** The opaque proof that this exact scope was confirmed for one Send. */
export interface RunConfirmation {
  readonly [RUN_CONFIRMATION_BRAND]: true;
  readonly runId: string | number;
  readonly revision: string;
  readonly provider: string;
  readonly model: string;
  readonly scopeHash: string;
  readonly engines: readonly ("tone" | "substance")[];
}

/** Mint the one-run confirmation. Call only from the Send handler. */
export function mintRunConfirmation(input: RunConfirmationInput): RunConfirmation {
  const parsed = RunConfirmationInputSchema.parse(input);
  const confirmation = {
    runId: parsed.runId,
    revision: parsed.revision,
    provider: parsed.provider,
    model: parsed.model,
    scopeHash: parsed.scopeHash,
    engines: Object.freeze([...parsed.engines]),
  } as unknown as RunConfirmation;
  Object.defineProperty(confirmation, RUN_CONFIRMATION_BRAND, {
    value: true,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return Object.freeze(confirmation);
}
