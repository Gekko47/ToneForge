---
name: toneforge-build-manifest
description: Verify the build, manifest, and format before committing — run the full verification chain in order.
---

# Build & Manifest

Before committing, the full verification chain must pass in order:
typecheck → lint → format → file-sizes → test → build → manifest validate.

## When to use

- Before committing any change.
- Debugging build, lint, or manifest validation failures.
- Setting up CI or adding new verification steps.

## Rules

### 1. Run the full verification chain before commit

`npm run verify` runs the `toneforge-repository-v1` graph from
`scripts/verification-graph.mjs`, in this order:

```text
typecheck -> lint -> format -> file-sizes -> secret-scan -> docs -> skills
           -> test -> coverage -> build-artifacts -> built-secret-scan
           -> manifest -> package -> package-check
```

- All stages must pass. A failing stage blocks the commit.
- Never commit with a partial run.
- `file-sizes` runs `npm run size:check` (owner `repository-code`) immediately
  after `format`. It caps tracked source files at 400 lines, tests at 500,
  fixtures at 600 and scripts at 400; pre-existing over-cap files are ratcheted
  in `scripts/file-size-baseline.json`. A baselined file may not grow, and
  `--write-baseline` may only lower or remove entries. A declared wiring
  exception needs the exact-path one-shot
  `--write-baseline --allow-growth <exact-path> --reason "<batch and justification>"`;
  wildcard or global growth is refused.
- The summary names the **owner** of a failure: `repository-code` is ours to
  fix, `dependency-install` usually means the registry or lockfile moved, and
  `build-package` points at `dist/` or the staged release.
- **A green automated run is never a release claim.** The `word-host-evidence`
  gate is recorded as `pending` because it is satisfied only by a person in a
  real Word host (ADR-0051).

**Evidence:** `scripts/verification-graph.mjs`; `package.json`.

### 2. Lint with zero warnings

`npm run lint` uses `--max-warnings 0`. Any warning fails the build.

- `@typescript-eslint/no-explicit-any: "error"` — no `any` types.
- `@typescript-eslint/no-unused-vars: "error"` with `^_` ignore patterns.
- `@typescript-eslint/consistent-type-imports: "error"`.
- `no-restricted-imports` enforces module boundaries (see
  `zoo-rules-deterministic-purity` and `zoo-rules-officejs-boundary`).
- `no-console` allows only `warn` and `error`. Use `logger` for info logs.
- `prefer-const: "error"`.
- `no-restricted-syntax` forbids `ForStatement` — use array methods or
  `forEach`.

**Evidence:** `eslint.config.mjs` base `rules` block (`no-explicit-any`,
`no-restricted-syntax`), the per-module `no-restricted-imports` scopes, and the
taskpane `no-restricted-syntax` block.

### 3. Format with Prettier, then verify with `prettier --check`

`.prettierrc.json` defines: `semi: true`, `singleQuote: false`,
`tabWidth: 2`, `trailingComma: "all"`, `printWidth: 100`, `endOfLine: "lf"`,
`bracketSpacing: true`, `arrowParens: "always"`.

- `npm run format` checks; `npm run format:write` fixes.
- `lint-staged` runs `eslint --fix` and `prettier --write` on staged
  `.ts`/`.tsx` files before commit (`.lintstagedrc.cjs`).

**Evidence:** `.prettierrc.json`; `.lintstagedrc.cjs`.

### 4. Validate the manifest

`npm run validate` runs `scripts/validate-manifest.mjs`, which checks the
unified JSON manifest (v1.30) against the schema and verifies referenced
files exist.

- The manifest must declare `extensions[].requirements` + nested
  `extensions[].runtimes[]` with an `openPage` action and `code.page` only
  (no `script`, since the build emits content-hashed bundles).
- Both `manifest.json` (v1.30) and `manifest.xml` (v1.10 fallback) must be
  kept in sync.

**Evidence:** ADR-0001 in `docs/decision-log.md`;
`scripts/validate-manifest.mjs`; `package.json` script `validate`.

### 5. Build must succeed

`npm run build` runs `webpack --config webpack.prod.js`. The build emits
`dist/` with content-hashed bundles. If the build fails, the add-in cannot
be sideloaded — fix before commit.

**Evidence:** `package.json` script `build`; `webpack.prod.js`.

## Referenced resources

- `package.json` — scripts and dependencies
- `eslint.config.mjs` — lint rules
- `.prettierrc.json` — formatting config
- `.lintstagedrc.cjs` — pre-commit hooks
- `scripts/validate-manifest.mjs` — manifest validation
- `scripts/check-file-sizes.mjs` — file-size guard
- `scripts/file-size-baseline.json` — grandfathered over-cap baseline
- `docs/decision-log.md` — ADR-0001 (manifest format)
- `.cline/rules/toneforge.md` — "Before committing" checklist
