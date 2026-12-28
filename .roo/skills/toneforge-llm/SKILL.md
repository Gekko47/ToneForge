---
name: toneforge-llm
description: Work with ToneForge's AI layer - providers, gateway, role bindings, prompts, consent gates and Selection. Use when changing src/ai or src/analysis/semantic, adding a provider, editing a prompt or response schema, or debugging a model call.
---

# AI layer

`.claude/rules/llm-privacy.md` holds the privacy rules. They outrank everything here.

## Which path is it?

| Path                         | Entry point                                     | Consent                                               | Result                                          |
| ---------------------------- | ----------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------- |
| Selection                    | `src/analysis/semantic/semanticReviewEngine.ts` | `semanticOptIn`                                       | A proposal; one tracked change if approved      |
| Tone                         | `src/analysis/tone/toneEngine.ts`               | `toneReviewConsent` and a per-run confirmation        | An advisory report. See `toneforge-tone-review` |
| Substance                    | `src/analysis/consistency/indexedEngine.ts`     | `consistencyReviewConsent` and a per-run confirmation | An advisory report. See `toneforge-consistency` |
| Earlier report, opinions     | `src/analysis/earlier/askAboutViews.ts`         | `earlierReviewConsent` and a Send per comparison      | Changed opinions, listed for the author         |
| Style learning (interpreted) | `src/style/profiler.ts`                         | An explicit opt-in                                    | A draft profile. See `toneforge-style-profile`  |

The old deviation and rewrite engines were removed (ADR-0055). Do not bring them back.

## Providers and roles

- `src/ai/providers/LlmProvider.ts` is the contract. Remote adapters extend
  `GatewayRoutedAdapter` and translate only the request and response shapes.
- `src/ai/gateway/` is the only code that talks to the credential service. The add-in
  never holds a key beyond submitting it once. OpenRouter, OpenAI and Claude differ only in
  `scripts/dev-gateway-providers.mjs` (ADR-0205).
- Two roles, `general` and `consistency_decision`, bind a connection to a model
  (`src/core/domain/LlmRole.ts`). `src/taskpane/settings/providerComposition.ts` builds
  the registry for each role.
- A decision model (`modelKind: "decisions"`) answers typed `questions` and writes no text, so only
  the second role may use one. `modelHost` limits a model to one company (ADR-0196).
- When the second role holds a decision model, it reads Tone and compares Substance statements, and
  the line beside Send names it (`src/taskpane/settings/toneRole.ts`). A finding is confirmed only
  by a model from a different, known maker (ADR-0199).
- An unbound role is unavailable, and says so. It never borrows another role's
  connection silently.

## A model call, done properly

1. Check consent, then build the prompt. Every builder throws unless
   `includeRawText === true`, so without consent no prompt exists.
2. Carry document text with `documentData` and state `DOCUMENT_DATA_RULE`
   (`src/shared/utils/documentData.ts`). Never place it among the instructions.
3. Bound it: input size, number of calls, and concurrency. Wait `requestTimeoutMs`, and
   check the reply with `looksTruncated` (both in `src/ai/providers/`).
4. Pass the `AbortSignal` through. A caller's abort is not retried; an internal
   timeout may be, through `withRetry`. Start the timeout when the call starts, not
   while it waits in a queue.
5. Parse with Zod. Use `.nullish()` for anything a model may leave out, because models
   return `null`. Count malformed output in coverage; do not hide it.
6. After the call, check that the run is current and the document unchanged before
   using the result.
7. Read a 200 for a failure inside it before using its text (`failedPartWay`). Expect a
   model to copy the quotation marks of text sent as JSON.
8. Log ids, sizes and timings only. Never log text, prompts or responses.

If a prompt or schema changes meaning, bump its version, so that session caches keyed
by it are not reused.

## Selection

`src/word/selectionScope.ts` reads the selection → `src/analysis/semantic/reviewPrompt.ts`
→ one model call → `src/analysis/semantic/reviewSchema.ts` → the local preservation
check → `src/analysis/semantic/session.ts` for freshness →
`src/reformat/semanticApply.ts`. Preservation is deterministic: a changed protected
fact blocks Apply, and a possible one needs the author's tick. The model cannot
override it, and text the author edits is checked again.

## Add a provider

1. An adapter in `src/ai/providers/`, extending `GatewayRoutedAdapter`.
2. Its id in `src/core/domain/ProviderConnection.ts`.
3. An explicit entry in `src/ai/gateway/oauthState.ts`.
4. Gateway support in `scripts/dev-gateway.mjs` if it needs a credential.
5. Tests in `tests/unit/ai/providers/` for the request shape, errors, abort and
   redaction, and an ADR.

## Test

Use `MockAdapter` with `{ provider: "mock" }`. Test a gate by asserting that it throws
and that the provider was never called. `tests/integration/privacyDataFlow.test.tsx`
covers what may leave the add-in; extend it when adding a path. `npm run smoke:llm`
uses a stand-in provider and proves nothing about a model. `npm run measure:live` makes
real calls with the developer's own key: only the owner starts it
(`docs/calibration-protocol.md`). A changed prompt makes its last result out of date.
