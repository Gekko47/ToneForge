---
paths:
  - "src/ai/**"
  - "src/core/config/**"
  - "src/core/domain/ProviderConnection.ts"
  - "src/taskpane/components/ProviderConnectionSettings.tsx"
  - "src/taskpane/components/RedactionSettingsSection.tsx"
  - "src/analysis/semantic/reviewPrompt.ts"
  - ".env"
  - ".env.example"
  - "scripts/dev-broker.mjs"
  - "scripts/dev-gateway.mjs"
---

# LLM Privacy and Credentials

Raw document text must never leave the add-in without explicit opt-in, and no
API key is ever persisted by the add-in.

## Rules

### 1. Prompt builders throw unless raw text is explicitly opted in

Every builder in [`src/ai/prompts/`](../../src/ai/prompts/) takes an
`includeRawText` option and throws when it is not `true`. Never bypass this. A
new prompt builder gets the same gate. Validate every response with a Zod
schema; never trust raw model output.

### 2. The add-in never persists a credential

Not in `Office.roamingSettings`, not in `localStorage`, not in the bundle, not in
a URL, not in a log line.

- [`ProviderConnection.ts`](../../src/core/domain/ProviderConnection.ts) has **no
  field capable of holding a secret**. A test reflects over the schema so a future
  field cannot quietly reintroduce one. If your change needs a credential, the
  architecture is wrong, not the test.
- The browser-held `apiKey` credential mode was removed (ADR-0049). Do not
  reintroduce it.
- [`env.ts`](../../src/core/config/env.ts) holds no secret field by design. Webpack
  compiles only an allowlisted, non-secret set. The gitignored `.env` is read
  only by the Node-side development broker.

### 3. A user's key is transient and gateway-held

OpenRouter, OpenAI and Claude take a user-held key (ADR-0205). It lives in **component
state only**, is submitted **once** over the loopback same-origin and
nonce-protected channel, and is **dropped when the request settles**, success or
failure. Only the opaque connection reference is persisted, and the key is held
in the local development gateway's memory (ADR-0050). Keep it in
`ProviderConnectionSettings.tsx`, a separate component, so it cannot leak into
`LlmSettingsDraft` — which has no field that could hold one.

### 4. One consent governs one feature

`semanticOptIn`, `consistencyReviewConsent`, `toneReviewConsent` and
`earlierReviewConsent` (ADR-0203) are independent; the spot and full-document consents are retired and kept only for
migration. None implies another, each defaults to `false`, and migration sets it
to `false` rather than deriving it. A change letting one consent enable another
contradicts ADR-0052/ADR-0163. The state persists every flag; `grantFeatureConsent` and `revokeFeatureConsent` in
`src/taskpane/settings/aiConsentActions.ts` are the single writers, and revoking
clears registered in-memory feature work. The consent record
(`aiConsentRecord`: latest `{action, at, via}` per feature key
`semanticReview`/`consistencyReview`/`toneReview`/`earlierReview`) is metadata only, holds no
document text, and is never a gate — the boolean flags remain the gates. Every
grant (including an inline grant) is visible in Settings, and a flag granted
before the record existed reads "Allowed (date not recorded)". Session grants for
re-check cover only already-disclosed text for the same provider/model/document
lineage and end on revoke, provider change, closing the pane (which only hides it, ADR-0193) or
_Stop AI re-checks_.
UI copy never says "unredacted"; the internal `allowUnredacted` field is a gate,
not a redaction pipeline. Tone requires both its persisted flag and a transient
per-run confirmation; its prompt builders keep the `includeRawText === true`
throw gate and its session caches are in memory only, never persisted or
logged.

### 5. Redact secrets and content everywhere

`redactSensitiveText` in
[`src/shared/utils/redaction.ts`](../../src/shared/utils/redaction.ts) is the
shared implementation. Credential-shaped, prompt-content, and document-content
fields are redacted from logs and recursive error context. Honor `AbortSignal`:
caller cancellation is non-retryable, an internal timeout is retryable.

### 6. Never commit secrets

`.env` is gitignored; `.env.example` is the committable template.
`npm run secrets:scan` and `npm run secrets:verify-build` are part of the
verification graph and will fail the commit.

## Referenced resources

- [docs/privacy-security.md](../../docs/privacy-security.md) — full posture
- [docs/decision-log.md](../../docs/decision-log.md) — ADR-0049, ADR-0050, ADR-0052
- [.claude/skills/toneforge-llm/SKILL.md](../skills/toneforge-llm/SKILL.md)
