/** One name for one thing, kept as a preferred term in the profile (ST-3). */
import { TerminologyRuleSchema } from "./StyleProfile";
import type { SparseProfilePatch } from "./variantStorage";

export function preferredTermPatch(source: string, replacement: string): SparseProfilePatch {
  return {
    path: ["language", "terminology"],
    value: TerminologyRuleSchema.parse({
      id: `kept:${source.trim().toLowerCase()}`,
      source,
      replacement,
    }),
    add: true,
  };
}
