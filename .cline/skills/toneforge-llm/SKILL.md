---
name: toneforge-llm
description: Work with ToneForge's provider-agnostic AI layer — role-bound connections in src/ai, the semantic review engine and preservation check in src/analysis/semantic, and the consistency adjudication path. Use when adding a provider, changing a prompt gate, wiring a role binding, implementing or debugging semantic review, or testing AI behaviour with MockAdapter. Apply Ponytail first — YAGNI, reuse existing code, minimal diff.
---

# LLM Integration for ToneForge

Two AI paths share one provider layer. Know which one you are changing before
touching either.

## When to use

- Adding a provider or changing an adapter.
- Wiring or debugging a role binding (`general`, `consistency_decision`).
- Building, gating, or validating a prompt.
- Implementing or debugging semantic review, preservation, or apply.
- Testing AI behaviour with `MockAdapter`.

Trigger phrases: "add a provider", "role binding", "semantic review", "preservation check", "prompt gate", "model returns null", "mock the LLM".

## When NOT to use

- Word reads, selection capture, or tracked-change mutation: use `toneforge-officejs`.
- The C1–C10 consistency engine: use `toneforge-consistency`.
- Persisted settings, consent flags, or state versions: use `toneforge-domain-state`.
- Pane copy, states, or layout: use `toneforge-fluent9-ux`.

## Two paths, one provider layer

| Path                                     | Entry point                                                                                     | Produces                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **Semantic review** (live, user-invoked) | [`reviewSemanticSelection`](../../../src/analysis/semantic/semanticReviewEngine.ts:145)         | `SemanticReviewResult`; an approved revision becomes one `Change` |
| **Consistency** (opt-in, whole document) | [`src/analysis/consistency/`](../../../src/analysis/consistency/README.md)                      | an ordinary `Finding` through `bridge.ts`                         |
| **Semantic style learning** (draft)      | [`parseSemanticStyleExtraction`](../../../src/analysis/semantic/semanticStyleExtraction.ts:165) | a draft `SemanticStyleProfile`; activation is a second press      |

The semantic **deviation** and **rewrite** engines were deleted (P7, ADR-0055).
`buildDeviationPrompt`, `buildRewritePrompt`, and `DeviationResponseSchema` no
longer exist. Do not reintroduce them; the review path replaced them.

## Roles, not one active provider

The layer is role-bound, and the bindings are persisted in state v15.

- [`LlmRoleSchema`](../../../src/core/domain/LlmRole.ts:32) is `general` or `consistency_decision`.
- [`LlmPurposeSchema`](../../../src/core/domain/LlmRole.ts:39) is `semantic_review`, `consistency_extraction`, or `consistency_decision`. Purpose is diagnostic; it never switches behaviour.
- A binding references an opaque `connectionId` plus `selectedModel`. It holds **no credential**.
- `reuseGeneral` lets the decision role reuse the general connection's credential with a different model. It is only meaningful for `consistency_decision`.
- Resolution is pure: [`resolveRoleBinding`](../../../src/taskpane/settings/llmRoles.ts:27), [`effectivePurpose`](../../../src/taskpane/settings/llmRoles.ts:37), [`setRoleBinding`](../../../src/taskpane/settings/llmRoles.ts:63), [`setReuseGeneral`](../../../src/taskpane/settings/llmRoles.ts:89).
- Registries are built per role: [`createRegistryForRole`](../../../src/taskpane/settings/providerComposition.ts:219), [`generalRegistryFromState`](../../../src/taskpane/settings/providerComposition.ts:286), [`decisionProviderFromState`](../../../src/taskpane/settings/providerComposition.ts:322).
- An unbound role is **unconfigured**, not silently borrowed. It must report itself as unavailable and fall back to the offline mock, never to another role's connection.

## Providers

- [`LlmProvider`](../../../src/ai/providers/LlmProvider.ts:1) — `complete`, optional `stream`/`redact`, `LlmRequest` with `AbortSignal`, `LlmResponse`, `LlmError`.
- [`GatewayRoutedAdapter`](../../../src/ai/providers/gatewayAdapter.ts:37) — the shared base every remote adapter extends.
- `openaiAdapter.ts`, `anthropicAdapter.ts`, `openRouterAdapter.ts` — thin wrappers over request/response shape only.
- [`MockAdapter`](../../../src/ai/providers/mockAdapter.ts:29) — scripted responses keyed by prompt substring; `configured` is always `true`.
- [`LlmRegistry`](../../../src/ai/providers/registry.ts:42) — selection and `completeWithFallback`; [`createLlmRegistry`](../../../src/ai/providers/registry.ts:160) builds one.
- [`src/ai/gateway/`](../../../src/ai/gateway/gatewayClient.ts:1) — the only module that talks to a credential service.

## Credentials

**The add-in never persists a key, in any store.** Not `Office.roamingSettings`, not `localStorage`, not the bundle, not a URL, not a log line.

- [`ProviderConnection.ts`](../../../src/core/domain/ProviderConnection.ts:1) has no field capable of holding a secret; a reflection test keeps it that way.
- Auth modes are `oauth`, `deploymentManaged`, `brokerApiKey`, and `none` (ADR-0049).
- OpenRouter's key lives in component state, is submitted once, and is dropped when the request settles (ADR-0050). The gateway holds it in memory.
- [`env.ts`](../../../src/core/config/env.ts:1) has no secret field. `.env` is read only by the Node-side development broker.

## Semantic review path

1. [`readSelectionScope`](../../../src/word/selectionScope.ts:165) reads the selection at the size of the selection — no whole-document read, no document hash.
2. [`buildSemanticReviewPrompt`](../../../src/analysis/semantic/reviewPrompt.ts:77) throws unless `includeRawText === true`. The gate is load-bearing: no prompt string exists without consent.
3. [`reviewSemanticSelection`](../../../src/analysis/semantic/semanticReviewEngine.ts:145) makes one bounded call. `SemanticReviewEngineOptions.includeRawText` is typed as the literal `true`.
4. [`SemanticReviewResponseSchema`](../../../src/analysis/semantic/reviewSchema.ts:42) validates the response. Fields a model may omit or null are `.nullish()`, not `.optional()` — a `null` must not trigger the repair path and a third call.
5. [`validatePreservation`](../../../src/analysis/semantic/preservationValidator.ts:266) is local and deterministic: protected facts and qualifiers.
6. Session freshness: [`checkSessionFreshness`](../../../src/analysis/semantic/session.ts:98) and [`isApplicable`](../../../src/analysis/semantic/session.ts:140) gate what may be offered for Apply.
7. [`src/reformat/semanticApply.ts`](../../../src/reformat/semanticApply.ts:1) turns an approved value into **one** `Change` → `ChangePlan`, then the ordinary gates and adapter. It produces no `Finding`, so nothing can be skipped by omission.

Limits: a whole-paragraph versus partial-range write is host-dependent, and the
selection-event question is open (ADR-0094). Unit tests are a typed contract, not
a host result.

## Rules

- Deterministic engines never call the LLM.
- One consent governs one feature: `semanticOptIn` and `consistencyReviewConsent` are independent; the spot and full-document consents are retired.
- Validate every model response with Zod. Never trust raw output.
- Honor `AbortSignal`. Caller abort is non-retryable; an internal timeout is retryable. Use [`withRetry`](../../../src/ai/providers/retry.ts:1).
- Never log prompt or document text; use the shared redaction utility.

## Adding a provider

1. Extend `GatewayRoutedAdapter` in `src/ai/providers/<name>Adapter.ts`; honor `request.signal` and implement `redact()`.
2. Add the id to `ProviderIdSchema` and, if user-selectable, `REMOTE_PROVIDER_IDS` in [`ProviderConnection.ts`](../../../src/core/domain/ProviderConnection.ts:29).
3. Set its `PROVIDER_OAUTH_SUPPORT` entry deliberately in [`oauthState.ts`](../../../src/ai/gateway/oauthState.ts:52).
4. Make sure a role binding can reference it; do not add a second settings path.
5. Add tests under `tests/unit/ai/providers/`, and an ADR to [`docs/decision-log.md`](../../../docs/decision-log.md:1).

## Testing

Always `MockAdapter` with `{ provider: "mock" }`. [`tests/setup.ts`](../../../tests/setup.ts:243) mocks `fetch`, so adapter tests stay offline. Test the gate by asserting a throw, not by inspecting prompt text. A mocked result is a typed contract, not an integration.

## Verification

Run the mirrored tests for `src/ai/` or `src/analysis/semantic/` and `npx tsc --noEmit`
first; then `npm run verify` once. The full graph is a finish line, not an edit loop.

## Referenced resources

- [`src/ai/providers/`](../../../src/ai/providers/index.ts:1) — provider contracts and adapters
- [`src/ai/gateway/`](../../../src/ai/gateway/index.ts:1) — credential service client, catalog, OAuth state
- [`src/analysis/semantic/`](../../../src/analysis/semantic/contracts.ts:1) — review contracts, prompt, schema, preservation, session
- [`src/core/domain/LlmRole.ts`](../../../src/core/domain/LlmRole.ts:1) — role bindings
- [`src/taskpane/settings/providerComposition.ts`](../../../src/taskpane/settings/providerComposition.ts:1) — per-role registries
- [`docs/privacy-security.md`](../../../docs/privacy-security.md:1) — privacy posture
- [`docs/decision-log.md`](../../../docs/decision-log.md:1) — ADR-0049, ADR-0050, ADR-0052, ADR-0094, ADR-0127

## Tools and permissions

This skill registers no executable tools. Live calls require a credential in the
gitignored `.env` and network access; all tests must stay offline.
