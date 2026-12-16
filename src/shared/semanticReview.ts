/**
 * Pure semantic-review constants shared by the engine, the task pane gates,
 * and the troubleshooting registry.
 *
 * No AI, Office, Word, or UI imports: this module is safe for every layer,
 * including the pure troubleshooting registry.
 */

/** The longest selection a semantic review will accept. */
export const MAX_REVIEW_SELECTION_CHARS = 20_000;

/**
 * Every way a semantic review or its application can fail, grouped by the
 * stage that raises them. The troubleshooting registry and the pane's copy
 * table both need to be exhaustive over the set.
 */
export const SEMANTIC_FAILURE_CODES = [
  // input_validation
  "E_INPUT_NO_CONSENT",
  "E_INPUT_NO_PROVIDER",
  "E_INPUT_NO_PROFILE",
  "E_INPUT_NO_SELECTION",
  "E_INPUT_SELECTION_TOO_LONG",
  // prompt_build
  "E_PROMPT_CONSENT_GATE",
  // provider_call
  "E_PROVIDER_AUTH",
  "E_PROVIDER_RATE_LIMIT",
  "E_PROVIDER_SERVER",
  "E_PROVIDER_CONTENT_FILTER",
  "E_PROVIDER_UNREACHABLE",
  "E_PROVIDER_UNCONFIGURED",
  "E_PROVIDER_CANCELLED",
  "E_PROVIDER_TRANSIENT",
  "E_PROVIDER_OFFLINE",
  // response_parse
  "E_RESPONSE_EMPTY",
  "E_RESPONSE_SCHEMA_INVALID",
  // preservation_check
  "E_PRESERVATION_SPAN_MISMATCH",
  "E_PRESERVATION_FACT_MOVED",
  "E_PRESERVATION_MEANING_FLAG",
  // apply
  "E_APPLY_NOT_ACTIONABLE",
  "E_APPLY_TARGET_NOT_FOUND",
  "E_APPLY_HOST_UNSUPPORTED",
  "E_APPLY_FAILED",
] as const;
export type SemanticFailureCode = (typeof SEMANTIC_FAILURE_CODES)[number];
