# ToneForge — Three-Engine Implementation Plan v2 (workspace-first revision)

**Status:** v2.1 — the owner decisions in §4.3 were recorded on 2026-12-19 (all approved; D32, D33 and D40 with amendments that are folded in below) · **Date:** 2026-12-19 (v2.0: 2026-12-18)
**Supersedes:** `toneforge-three-engine-implementation-plan-reviewed.md` ("**R**" in this document) as the execution plan. R stays in the repo as the detailed reference specification (`plans/archive/`), and this plan points into it instead of copying it.
**Repo basis:** `ToneForge-main` archive, marker `224dd6a2e4d1fb07f4dce55da45ce57ebd4ace94` (the same archive R was written against), 326 source files, 71,955 source lines, 290 test files, persisted state v15, last ADR `ADR-0158`.

**One-paragraph summary.** R's engines are well specified, evidence-led and honest about their limits. What it does not give the author is a **way to finish the job**: Tone issues can be read but not fixed or dismissed in v1, Substance decisions end in a copy-list, every edit stales the result and forces a full, re-consented, model-priced re-run, and the user sees none of this until batch ~25 of ~50. This revision keeps R's engine design and changes three things: (1) a **resolution-path invariant** — no issue class ships without a way to fix it, keep it, or dismiss it, and a way to re-check it cheaply; (2) a **review workspace** with one issue model, one decision vocabulary and one run/consent panel across Style, Tone and Substance; (3) **vertical slices** — the first slice fixes today's friction on today's engines, and each engine arrives with its fix path, not after it.

**Changes in v2.1 (owner decisions of 2026-12-19).**
1. **Consent is recorded and visible.** Every grant and revoke of an AI feature — including the inline *Allow* on the run panel — is stored (feature, date, where it was granted) and shown in **AI providers and features**, with a Revoke button (§3.4, W1.4).
2. **The wording ladder (§3.9).** For Tone, the card first explains *why* the passage differs. You can fix it yourself, acknowledge and skip it, or write your own replacement. Only after the replacement option has been offered can you ask the model for a suggestion. The same ladder governs any model-written wording elsewhere.
3. **Lenses stay in the side navigation.** Style, Tone and Substance are drawer entries under *Review*, next to *Review document* and *Review selection* (§3.8).
4. **One decision vocabulary**, now *Fix · Go to · Acknowledge and skip · Not an issue · Next* (replaces "Keep as is"; status `acknowledged`).
5. **Spelling and hyphenation (D2), the Send action (D32), confidence tiers (D34) and the document-first baseline (D36) are approved**, so their batches are unconditional and the "if pending" fallbacks are removed.

---

## 0. How an agent uses this plan

### 0.1 Order of authority and notation

1. The repository code and tests (what is true now). 2. `ROADMAP.md` (canonical status vocabulary and release gates). 3. This plan. 4. R.
2. `R:§5.2` / `R:B2.4` mean "that section / batch of the reviewed plan". A batch line **Spec: R:Bx.y** means: implement that batch as R states, **plus the deltas listed here**. If a delta contradicts R, the delta wins. If the code contradicts R or this plan, the code wins; record it in `plans/three-engine-deviations.md` (one line: batch, what differed, what you did).
3. Batches are named `W<phase>.<n>`. R's IDs are never reused here.

### 0.2 Per-batch loop

1. Read **only** the batch, its `Read first` list (≤ 8 files; use `sed -n a,bp` for files over 400 lines; never open `PaneRouter.tsx` whole) and the R sections it names.
2. Write the failing tests first for new behaviour. Implement. Keep wiring edits to baselined files ≤ 15 lines.
3. Verify: `npx tsc --noEmit` · `npx eslint <changed paths> --max-warnings 0` · `npx vitest run <changed test paths>` · `npm run size:check` (after W0.2) · `npm run docs:validate` when docs changed. Run `npm run verify` at the end of each phase.
4. Commit using the batch's message (conventional commits; `commitlint.config.cjs` scopes are warn-level). One commit per batch; split `a`/`b` when a batch would exceed ~15 files or ~600 changed lines.
5. Append one line to `plans/three-engine-progress.md`: batch id · commit · commands run and results · anything left `not run`.

### 0.3 Hard limits (carried from R §2.3, unchanged)

`src/**` ≤ 400 lines, `tests/**` ≤ 500 (fixtures ≤ 600), `scripts/**` ≤ 400, functions ≤ 60 lines. Existing oversized files are baselined and only receive ≤ 15-line wiring edits. New behaviour goes in new modules. Speed is a product requirement: local stages are synchronous, linear and allocation-light; regexes are compiled at module scope; models are used only where the plan says.

### 0.4 Owner decisions file

`plans/decisions.md` holds one line per owner decision: `D2: approved | declined | pending`. The agent **never infers** a decision. `pending` means: skip the batches that depend on it, record that in the progress ledger, continue with everything else. The decisions are listed in §4.3; **D2, D32, D33, D34, D36 and D40 were approved on 2026-12-19** and W0.1 pre-records them.

### 0.5 Stop conditions

Stop and write a note in the progress ledger when: a gate still fails after three attempts; a `VERIFY` item shows the plan's premise is false and the code-wins rule cannot resolve it safely; or a change would let document text reach a provider without the two consent gates (§3.4). Never mark the Word-host release gate, live-model benchmark, owner-annotated calibration or real-document timing as passed; those are human evidence.

### 0.6 Environment

`package.json` requires Node ≥ 26 and npm ≥ 12. **Verified in this review:** `npm ci` under npm 10 fails with `EUSAGE … Missing: @noble/hashes@2.5.1 from lock file`, so a baseline taken on an older toolchain is not a baseline. If the agent's environment is older, record `not run (toolchain)` for every command rather than substituting one.

---

## 1. Review of the reviewed plan

### 1.1 What was checked against the repository

| Claim in R | Result |
| --- | --- |
| Same archive; 326 files / 71,955 lines / 290 test files; state v15 (`ToneForge.State.v15`); last ADR 0158 | **Confirmed** |
| No `analysis/tone`, `analysis/structure`, `analysis/combined`, `rules/variants` exist | **Confirmed** |
| `allowUnredacted=false` makes the engine skip extraction rather than redact (`indexedEngine.ts:423`) | **Confirmed** — and it is the root of the dead-end described in F4 |
| Consistency page builds its document with an inline builder (`ConsistencyReview.tsx` ~95–150) | **Confirmed** |
| `PaneRouter.tsx` 1,939 lines; `routes.ts` is the destination registry with stable keys | **Confirmed** |
| `semanticReviewEngine.ts` 754 lines | **Stale** — 831. `claim.ts` 417 → 418. (R's own rule "derive from source" covers this; no action beyond the baseline batch.) |
| B0.1 `npm ci` baseline | **Cannot pass on npm < 12** (see §0.6) |
| Repo health (this review, Node 22.23.5, `npm install --ignore-scripts`) | `tsc --noEmit` exit 0 in ~20 s. Full `vitest run` did not finish inside the 280 s sandbox limit; no failure appeared in the visible output. **Not a baseline** — W0.1 must record real numbers on Node 26. |

Other repository facts this revision relies on (all read from source): the first Deterministic Review with no profile renders only "No deterministic style profile is active. Open Deterministic Style to create one" (`ReviewWithoutProfile.tsx`); Home's setup list includes "Semantic Style → Semantic profiles → **Create empty profile**" (`setupStatus.ts`); Deterministic Review already has a previous/next/accept/accept-all/skip/ignore overlay and persisted ignores (`IgnoredFindingSchema`); `findingNavigation.ts` already owns a race-safe "go to passage"; `documentObserver.ts` already re-scans deterministic rules on document change; `reformat/semanticApply.ts` already turns an approved passage rewrite into a tracked change behind protected-fact and preservation checks; `docs/onboarding.md` is a **developer** setup guide, not a user guide; no rule today checks internal references (only `structure/headingHierarchy` and `integrity/*`).

### 1.2 What works — keep it

| # | Keep | Why it is right |
| --- | --- | --- |
| K1 | The ownership split: **Style = surface form, Tone = expression, Substance = meaning** (`R:§5.1.1`), with C1/C6 guards so a spelling variant is never reported as a substantive conflict | Prevents the same defect being reported three times; matches how a reviewer thinks |
| K2 | Dominant-form logic and typed profile expectation (`silent`/`single`/`one_of`), `profile_conflict` vs `no_dominant`, exact-render adapters with round-trip property tests (`R:D3–D5`, `R:§5.1.4`) | Corrections are exact or they are manual; nothing is silently rewritten |
| K3 | Precision-first Substance: evidence gate (G1), value re-parse (G2), explanation outcomes (G4), cluster/outlier view (G5), "Checked and explained" list, trap fixtures, conflict precision as the headline metric | Directly attacks the false-conflict problem that kills trust in review tools |
| K4 | Honest coverage everywhere, no composite score, no certification, "internal coherence, not external truth" (`R:D18, D27, D28`) | Correct for professional documents; keeps claims defensible |
| K5 | Privacy discipline: raw-text gate on prompt builders, session-only caches, injection tests, no document text in logs or storage | Matches `.cline/rules/llm-privacy.md` |
| K6 | Performance discipline: measured features computed locally, linear stages, bounded concurrency, batch budgets, sampling disclosed, named budgets (`R:§2.4`) | Speed is a stated product requirement |
| K7 | Tone card design (`R:§5.6`): headline, this passage vs compared with, why it matters, priority/confidence as words, details collapsed; plain-language rules and banned-term tests | Good reading experience; reused as-is |
| K8 | Size guard with ratchet baseline, `VERIFY` discipline, batches with gates, `provenance: synthetic-authored` fixtures | Makes autonomous execution safe |
| K9 | Gating spelling (D2) behind an explicit owner decision and keeping every other family independent of it | Right shape; the owner approved D2 on 2026-12-19, so W3.8 is unconditional |

### 1.3 What does not work — findings and disposition

Severity: **C** blocks the product goal (consistency the author can actually achieve), **H** materially hurts adoption or correctness, **M** quality or maintainability, **L** polish.

| ID | Sev | Finding (evidence) | Disposition in v2 |
| --- | --- | --- | --- |
| F1 | C | **Tone has no correction path in v1.** R:D10/D21 make Tone advisory with "review prompts" that are not actions; "mark intentional" is omitted until semantics are proven (`R:B3.12`); the only way to act is a Semantic Review hand-off placed in the **last** Tone batch (`R:B3.14`), optional, and shown only if exact-range hand-off can be proven and `semanticOptIn` is on. An issue the user can neither fix nor dismiss is noise; people stop opening the page. | ADR-0163 resolution-path invariant; W4.11a/b ship the wording ladder (§3.9) with the Tone page: *why it differs* first, then *I'll fix it myself* (auto re-check), *Write a replacement* (own text, checked and previewed), *Acknowledge and skip* and *Not an issue*; a model suggestion is the last rung. Tone still never writes by itself. |
| F2 | C | **Substance decisions go nowhere.** The decision panel (`R:B4.5`) ends in "Corrections to make", a copy list; `suggestedText` has "no apply action"; decisions are session-only; nothing detects that a statement was later fixed. | W5.6 value-alignment proposals (exact, previewed, through the existing reviewed-apply path) for typed values; W5.7 local re-check; tray with status and export. |
| F3 | C | **The fix → re-check loop is broken.** Any edit makes Tone/Substance results stale (`R:B3.12` stale notice); recovery is a whole new run with a fresh unchecked confirmation, fresh preflight and a full model bill. People fix 3 things, re-run once, and then stop iterating. | §3.7: changed-block detection from the shared structure; session caches (Tone segments, Substance extraction batches) so only changed text is re-sent; a session grant covering re-checks of text already disclosed; local-only re-check wherever possible. |
| F4 | H | **Consent friction and a dead end.** Today: configure provider → find and enable consent in settings → open page → *Check Consistency* → tick *Allow unredacted evidence* → *Start*. If the box is left unticked the run "succeeds" and compares nothing ("Extraction was skipped…", `indexedEngine.ts:423`). The box is named for a redaction path that does not exist. R repeats the pattern for Tone and again for Combined (two persisted flags plus two unchecked per-run boxes). | ADR-0162: one **AI run panel**; first-time consent is granted inline on that panel; the per-run confirmation is an affirmative **Send and review** action that names the destination and size — never an unchecked box that disables the work. Both gates remain in the engines. |
| F5 | H | **Value arrives last.** R's first user-visible change is B2.13 after thirteen backend batches; Tone's page is B3.12 after eleven; Substance's cards B4.5; Combined B5.3; nothing addresses today's friction. | Vertical slices (ADR-0165, §6): Phase 2 fixes today's friction and ships the workspace on the **existing** engines before any new engine. |
| F6 | H | **Navigation and vocabulary.** R adds Tone and Combined to a review group that already has "Deterministic Review", "Semantic Review" and "Consistency Review" — five destinations, two of them jargon, contradicting R's own banned-terms rule, and Tone vs Semantic Review overlap is unexplained. Three card types with three decision vocabularies; no single to-do. | ADR-0161: one **Review document** entry, three lenses (Style · Tone · Substance) with one-line descriptions, one item shell, one decision vocabulary, one to-fix tray. Route keys stay stable; labels change (`routes.ts` explicitly allows that). |
| F7 | H | **Style shows nothing until a profile exists** (verified), although D5 internal consistency needs no profile (`silent` expectation). First run is an empty page. | W2.4: zero-setup Style — a document-only policy makes internal-consistency findings available immediately; a profile adds compliance. |
| F8 | H | **The headline *Conflict* class is unreachable for most users.** G3 requires a *different* provider/model for corroboration (`R:B4.3`); most users have one model. Every model-judged conflict is demoted to *Possible conflict*. | ADR-0164: split *class* from *confidence*. Conflict is reachable by deterministic proof, distinct-model corroboration, or a same-model **self-consistency** check, and the card says which. Honest labels; nothing is called independent. |
| F9 | M | **Tone baseline is a per-run, three-way choice with no stated default**, while the default setup path creates an *empty* semantic profile (verified) and `inferred` needs ≥ 3 sections and ≥ 600 words. A first run starts with a decision the user cannot make yet. | ADR-0166: no mode choice. The **document itself** is always the baseline (the core principle); profile and governance pins are an overlay when present; presets only as a fallback and under *More options*. |
| F10 | M | **Tone raises all 16 dimensions equally.** R already rates T11/T13 low severity; T4/T10/T12/T14 are weakly actionable; the 120-segment cap means ≈ 18,000 words max, so a 50,000-word report is ~64% unseen with no "full" option except editing a constant. | Registry gains `surface: issue \| minor \| descriptive` (§3.5). Run panel offers **Quick** (sampled) and **Full** (all text) with time and size shown; cached segments make Full-after-Quick cheap. |
| F11 | M | **Internal inconsistencies in R.** `§5.6` expands 12 cards by default; `B3.12` says one card expanded at a time. B2.3 is named "S1 wiring" but wires every family. `B1.4` lists two files twice. Stale line counts (§1.1). | Resolved in the batches below (one card expanded at a time; queue model). |
| F12 | M | **Plan is not agent-friendly.** 233 KB / 1,542 lines (~58k tokens) exceeds the working context of the cheaper models the owner mixes in; user-facing documentation is routed to `docs/onboarding.md`, which is a developer guide; there is no in-product first-run help. | §0 protocol; batches ≤ ~120 lines; R referenced by section; W7.4 adds in-product help and a user guide. |
| F13 | M | **Speed work is last and optional.** Consistency extraction batches run sequentially today; concurrency is `R:B6.3`, optional, after Combined; there is no extraction cache so re-checks re-pay. | W1.6 moves the pool and scheduler to Phase 1; W2.6 delivers concurrent extraction plus a session cache early. |
| F14 | M | **Coverage gaps against "consistent with itself".** Nothing checks that "see section 5.3" or "Table 4" points at something that exists, that terms are defined before use, or compound/hyphenation variants (`e-mail/email`, `co-operate/cooperate`) and serial-comma mixing. | Style families S10 (internal references), S1b (hyphenation/compounds) and S4b (serial comma) — local, deterministic, no model. |
| F15 | L | Decisions (not-a-conflict, intentional) are session-only with no export; Style's persisted ignores and the others behave differently. | Shared status model; *Copy review log*; persisted decision keys are a documented deferral with a trigger (§4.2). |
| F16 | L | Three persisted consent flags in "Redaction settings"; no single place to see what AI features can send. | W1.4: one **AI features** settings panel listing each feature, its flag and what it sends (flags stay separate; none derived from another). |

### 1.4 Engine robustness against the document-consistency principle

| Engine | Robust | Needs |
| --- | --- | --- |
| **Style** | Closed lexicons, exact-render adapters, exemptions and coverage counters, dominant-form decisions, no model | Runs only with a profile today (F7); high-value families should ship first (units, numbers/dates, typography) so the card UX is exercised early; add S10 references, hyphenation, serial comma; one-click path for exact, safe groups |
| **Tone** | Local measurement, sampling disclosure, cache, injection tests, verbatim-excerpt validation | A fix path (F1), document-first baseline (F9), noise control by tier (F10), Full mode, cheap re-check (F3) |
| **Substance** | Gates, verdict classes, comparison view, trap corpus | Reachable *Conflict* class (F8), an action after the decision (F2), local re-check for value conflicts, extraction cache and concurrency (F13) |
| **Combined** | Per-engine reports, no score, related links | Should be the *workspace the user lives in*, not the last batch; related links as chips on cards; progress (open vs resolved) without a grade |

---

## 2. UX review

### 2.1 Journeys: today, R as written, and the v2 target

Counts are user actions (clicks/ticks/selections), excluding typing an API key. "Today" was read from the source; "R" is projected from R's batches.

| Journey | Today (verified) | R as written | v2 target |
| --- | --- | --- | --- |
| **J1** First useful Style result | Home → *Complete setup* → Deterministic Style → build and save a profile → Deterministic Review. ≥ 5 actions and a style sample; the Review page is empty until then | Unchanged (profile still required) | **1** — Home → *Review document*. Document-only policy, no setup (F7) |
| **J2** First Substance result (provider already connected) | Settings → find and enable consent → Home → Consistency Review → *Check Consistency* → **tick** *Allow unredacted evidence* → *Start*. 7 actions, 3 pages, one dead end (box unticked = nothing compared) | Same | **4 first time** (Review document → tick Substance → *Allow* inline → *Send and review*); **2 afterwards** |
| **J3** First Tone result | n/a | Settings consent toggle → (setup nags for an empty semantic profile) → Tone Review → choose baseline mode → preflight → dialog, tick unchecked box → Run. ~8 actions, 3 pages, two choices the user cannot yet make | **4 first time**, **2 afterwards**; no mode choice; no profile needed |
| **J4** Fix a Style group (e.g. 14 × "-ise" against 1 × "-ize") | Per-finding overlay: accept one by one or *Accept all of type* | Summary row → card → choose an option (nothing preselected) → preview → Apply + confirmation: 4–5 | **1** for an exact, safe group with tracked changes on (summary toast, undo is Word's reject); **2–3** otherwise |
| **J5** Fix a Tone issue | n/a | Read card; *Go to*; edit by hand; result goes stale; full re-run with fresh consent (≥ 4 more). Hand-off to rewrite is optional, last batch, extra consent | The card opens with *why it differs* (0 actions). **Own fix:** 0 extra (Go to, edit, banner re-check). **Own replacement:** **2** (open the panel → *Apply my replacement*). **Suggested rewrite:** **3** (open the panel → *Ask for a suggested rewrite* → *Apply*), +1 the first time for the inline Allow |
| **J6** Resolve a Substance conflict | Read, step through contradictions; nothing else | Decide → copy "Corrections to make" → edit by hand → whole-document re-run | **3** for a typed value (decide → *Make this match* preview → Apply); manual edits re-checked locally |
| **J7** Continue triage after a pause | Style findings persist; consistency report held while the pane lives | Session-only; any edit stales | Items keep status for the session; *Copy review log* for the record; re-check is incremental |

### 2.2 Principles adopted

- **P1 Zero-setup first result.** The first thing a new user sees is a real finding list, produced locally, without a profile, provider or consent.
- **P2 One primary action per screen state**, named for its outcome ("Fix 14 spellings", "Send 12,400 words to OpenRouter and review").
- **P3 One consent moment.** Disclosure and the affirmative action are the same control. No unchecked box may disable the work it sits beside.
- **P4 No dead ends.** Every issue offers a way to fix it, keep it, or dismiss it, and every state offers a next step (resolution-path invariant, §3.3).
- **P5 Re-checking is cheap and mostly automatic.** After an edit only the changed text is re-examined; local re-checks need no confirmation.
- **P6 Progress, not grades.** "23 open · 8 resolved", never a score, never pass/fail (D27 stands).
- **P7 Plain language everywhere**, including navigation and Home; the banned-terms test covers them.
- **P8 One interaction model.** The same card anatomy, the same four decisions, the same keyboard order in all three lenses.
- **P9 Defaults that need no expertise.** The document is the baseline; the engines pick Quick vs Full from document size; advanced options sit under *More options*.

---

## 3. Product design

### 3.1 Review workspace

One destination, **Review document**, hosts the three lenses. **Style, Tone and Substance also stay in the side navigation** (D40): each entry opens the same workspace on that lens and shares its store, so a result produced in one lens is visible from the others, and ribbon commands still arrive in the right place (route keys are stable).

```text
┌ Review document ─────────────────────────────────┐
│ RUN PANEL                                        │
│  ☑ Style      how it is written    stays on this PC
│  ☐ Tone       how it sounds        [Allow]  ≈ 2 min
│  ☐ Substance  what it says         [Allow]  ≈ 3 min
│  ◉ Quick (samples part of the text)  ○ Full (all text)
│  To: OpenRouter · model-name · 12,400 words      │
│  [ Send 12,400 words and review ]   Style only ▸ │
├──────────────────────────────────────────────────┤
│ TO FIX   23 open · 8 resolved       [Copy log]   │
│ Style 9 · Tone 6 · Substance 8   filters ▾       │
├──────────────────────────────────────────────────┤
│ ▾ The summary states this more firmly than 5.2   │  ← one card expanded
│   Tone · High priority · Moderate confidence     │
│   WHY IT DIFFERS: no qualifying words here, while│
│   most claims in this section are qualified.     │
│   This passage        │ Compared with            │
│   [I'll fix it myself] [Write a replacement]     │
│   [Acknowledge and skip]  Not an issue ▾         │
│                        Also flagged: Substance ▸ │
│ ▸ 14 uses of "-ise" against 1 "-ize"  (Style)    │
│ ▸ Completion date differs  (Substance)           │
│ Minor differences (n) ▸  Checked and explained ▸ │
│ COVERAGE what was and was not examined           │
└──────────────────────────────────────────────────┘
```

Run panel behaviour is §3.4; the queue is a view of one store (§3.2). Style results appear the moment they are ready, without waiting for the AI engines.

### 3.2 One issue model: `ReviewItem`

Engines keep their own reports (D17 stands). A **presenter** per engine turns a report entry into a view-model; the workspace only knows this shape. It lives in `src/taskpane/workspace/` and is never persisted.

```ts
type EngineId = "style" | "tone" | "substance";
type ItemStatus = "open" | "fixed" | "acknowledged" | "notAnIssue" | "deferred" | "needsRecheck";

interface ReviewItem {
  key: string;                         // engine's stable issue/group id
  engine: EngineId; itemClass: string; // e.g. "variant-group" | "tone-issue" | "conflict"
  priority: "high" | "medium" | "low" | "info";
  confidence?: "low" | "moderate" | "high";
  headline: string; summary: string; whyItMatters?: string;     // plain language
  passages: readonly { role: "this" | "compared" | "other"; label: string;
                       excerpt: string /* ≤ 240 */; locator: LocatorRef }[];
  resolutions: readonly ResolutionOption[];   // INVARIANT: at least one
  recheck: RecheckSpec;                       // INVARIANT: always present
  related: readonly ItemRef[];                // chips, never merged items
  details?: DetailBlock;                      // collapsed technical text
}
interface ResolutionOption {
  id: string;
  kind: "apply" | "replace" | "suggest" | "edit" | "decide" | "acknowledge" | "notIssue" | "updateStandard";
  parent?: "replace";                          // "suggest" renders only inside the replace panel (§3.9)
  label: string; description: string;         // outcome-named, plain language
  enabled: boolean; disabledReason?: string;  // a disabled option must say why
  preview?: () => Promise<ChangePreview>;     // required for apply, replace and suggest
  needs?: readonly ("aiConsent" | "semanticConsent" | "hostSelection")[];
}
type RecheckSpec =
  | { mode: "live" }                          // Style: the document observer re-scans
  | { mode: "local"; run: () => Promise<RecheckOutcome> }
  | { mode: "model"; segmentIds: readonly string[] };  // needs the session grant
```

Standard decisions, in this order and with this wording in every lens: **Fix** (the engine's primary resolution; for wording issues, the ladder in §3.9), **Go to**, **Acknowledge and skip** ("I have seen this and am leaving it"; optional "this is intentional" note; status `acknowledged`, counted as resolved, listed under *Skipped*, reversible), **Not an issue** (status `notAnIssue`; Style reuses the persisted ignore), **Next**. Status `fixed` is set only by a re-check, never by a click.

### 3.3 Resolution-path matrix (ADR-0163)

No issue class may ship until it appears in this table with a working resolution and a re-check. Any resolution in which a model writes wording is the **last rung** of the ladder in §3.9. `tests/unit/workspace/noDeadEnds.test.ts` builds every presenter's output from fixtures and fails if any item lacks an enabled-or-explained resolution or a `recheck`.

| Engine · class | Primary resolution | Other resolutions | Re-check | Safeguards |
| --- | --- | --- | --- | --- |
| Style · variant group, profile requires one form | **Change N to match the profile** (preview; one click when exact and safe) | Change to match the document; Update profile; Acknowledge and skip | live (observer) | Exact-render adapter or manual list; reviewed-apply; tracked changes |
| Style · profile conflict / no dominant | **Choose the form** (nothing preselected), preview, Apply | Update profile; Acknowledge and skip | live | Same |
| Style · possible inconsistency | **Go to** and edit | Not an issue (persisted ignore) | live | Never batch-applied |
| Style · internal reference (S10) | **Go to** and edit; one-candidate hint when exactly one near match exists | Not an issue | live | No auto-fix |
| Tone · departure from the document or profile | **Why it differs** is shown first; the author then chooses **I'll fix it myself** · **Write a replacement** · **Acknowledge and skip** (§3.9) | Not an issue; Update standard (profile departures only); inside *Write a replacement*: **Ask for a suggested rewrite** (last rung) | re-profile changed segments; local measure first | Explanation before any action; the author's own text is checked locally and previewed before it is applied; model-written wording only on request through the existing semantic rewrite rails (protected facts, preservation validation, `semanticOptIn`); the Tone engine itself never writes |
| Tone · summary stronger than detail (T5/T6/T16) | Same ladder, with the *summary* passage as the target and the supporting passage as the reference | Acknowledge and skip (brevity intended) | as above, plus related Substance chip | Same rails |
| Substance · conflict between typed values | **Decide which is correct → Make this match** (value alignment, preview, Apply) | Edit by hand; *Neither: investigate* (stays open with a note); *Not a conflict* with a reason | **local**: re-resolve both spans, re-parse values | Exact value substitution only; dependants not recalculated and the preview says so |
| Substance · conflict, non-value (qualitative) | **Decide which is correct → Go to the other statement** | *Write a replacement* for the other statement (own text, previewed), and only inside that panel *Ask for a suggested rewrite* with the chosen statement as protected fact; Not a conflict | re-extract changed statements (cache) | Same ladder and rails |
| Substance · differs from the rest | **Align to the majority** (typed values: proposal; else Go to) | Mark reviewed; Not a conflict | local / cache | Same |
| Substance · possible conflict | **Go to both** | Promote to decision; Not a conflict | local / cache | Collapsed list, lower prominence |

### 3.4 AI run panel and consent (ADR-0162)

| State | What the panel shows | Primary action |
| --- | --- | --- |
| Style only | "Stays on this computer." | **Review** |
| AI engine, consent off | Per-engine row with an inline **Allow** switch (sets the persisted flag and writes the consent record; no navigation) | switch, then **Send and review** |
| No provider | "Connect an AI provider" with a return path (opens LLM Settings and comes back here) | **Connect** |
| Ready | Destination provider and model, words/characters per engine, what is excluded (headers, footers, notes, quotations per exclusions), "exact text is sent, nothing is stored", estimated time, Quick/Full | **Send 12,400 words and review** |
| Running | Per-engine progress (`aria-live`), Cancel | **Cancel** |
| Partial | Engines that finished stay; the failed one offers *Try again* | — |
| Consent revoked mid-run | Work aborts, AI session data cleared, message names the setting | — |

Rules. (1) Both gates stay in the engines: persisted feature flag **and** a transient run confirmation (`{runId, revision, provider, model, scopeHash}`) that only the **Send** action can create; `allowUnredacted: true` is set from it internally (field name unchanged to avoid a state migration; **no UI copy uses the word "unredacted"**, because no redaction exists). (2) Flags stay separate — `semanticOptIn`, `consistencyReviewConsent`, `toneReviewConsent` — none derived from another. (3) *Re-check*: a **session grant** covers re-checks of text already disclosed, to the same provider and model, for the same document lineage; the first re-check shows "Send 2 changed paragraphs (≈180 words) and re-check" as an affirmative button with an optional, unticked "don't ask again this session"; it ends on revoke, provider change, pane close or *Stop AI re-checks*. (4) Preflight makes no provider call and sends no text. (5) **Consent record.** Every grant and revoke — from Settings or from the run panel — is stored as `{feature, action, at, via: "settings" | "run-panel"}` (latest per feature) and shown under **AI providers and features › AI features**, for example "Tone review — allowed from the Review panel on 19 Dec 2026 · Revoke". The run panel shows "Allowed on 19 Dec 2026 · Manage in Settings" beside each allowed engine, so an inline grant is never invisible. A flag granted before the record existed reads "Allowed (date not recorded)". The record is metadata only (feature, time, place); it is never read as a gate — the boolean flags remain the gate — and it holds no document text.

### 3.5 Tone: document-first baseline, tiers, Quick and Full (ADR-0166)

- **Baseline.** The document's own dominant behaviour per dimension is always computed (needs ≥ 3 sections and ≥ 600 observed words, ≥ 60% dominance; otherwise the dimension is skipped and disclosed). A populated semantic profile and explicit governance pins add **compliance** checks on top (`profile_departure`); presets (`R:§B3.7`) apply only when the document is too short to infer *and* no profile exists, and live under *More options*. The user is never asked to pick a mode. Cards say **"differs from the rest of the document"** or **"differs from your profile"**.
- **Tiers** (registry attribute `surface`): **issue** — T1, T2, T3, T5, T6, T7, T8, T9, T15, T16; **minor** (listed under *Minor differences*, only when ≥ 3 sections show it) — T4, T10, T12, T14; **descriptive** (shown in the section strip and Details, never raised) — T11, T13. All 16 stay in the registry and coverage matrix; promotion to `issue` needs calibration evidence (W7.1).
- **Quick / Full.** Quick caps at `TONE_MAX_SEGMENTS` (initial 120); Full lifts it to `TONE_MAX_SEGMENTS_FULL` (initial 600) and shows the larger estimate. Quick is the default only when the document exceeds the Quick cap. Segments profiled in Quick are cached, so Full afterwards processes only the rest.

### 3.6 Substance: reachable conflicts and a way to act (ADR-0164)

**Class and confidence are separate.** The class says what the human must do; the confidence says how sure the engine is.

| Evidence | Class | Confidence label shown |
| --- | --- | --- |
| Deterministic: both quotes verbatim (G1) and re-parsed values disagree (G2) | Conflict: decide which is correct | High — "found by direct comparison" |
| Model verdict + distinct provider/model also says contradiction | Conflict | High — "confirmed by a second model" |
| Model verdict + same-model **self-consistency** check (evidence-only prompt, reversed statement order) also says contradiction | Conflict | Moderate — "checked twice by the same model" (never called independent) |
| Self-consistency or distinct-model check disagrees, is unavailable or capped | Possible conflict | Low |
| Anything failing G1 | Withheld and counted | — |

**Value alignment.** After the author decides which statement is correct, a `ValueAlignmentAdapter` proposes replacing **only the other statement's value text** with the chosen value (same unit/format when both parse to the same kind: quantity, date, percentage, currency, status enumerations the normalisers already know). It produces a `Finding`-shaped correction (`range`, `actual`, `expected`) that flows through `planDeterministicChange` and the existing reviewed-apply path — no new write path. The preview reads "12 weeks → 14 weeks (section 5.2)" and says "Figures that depend on this value (for example totals) are not recalculated." If the value span cannot be located exactly, the option is disabled with that reason.

### 3.7 Cheap re-check (ADR-0167)

1. **Changed-block detection.** The shared structure (W2.5) stores `{nodeId, textHash}` per block. A re-check reads a fresh snapshot, diffs hashes, and maps changed blocks to Style groups (live), Tone segments, Substance statements/extraction batches and items.
2. **Session caches** (in memory, never persisted, cleared on consent revoke, document switch and disposal): Tone segment observations keyed by text hash + prompt/schema/registry versions + provider + model; Substance extraction batches keyed likewise. A re-check sends only uncached (changed) text.
3. **Local first.** Style re-scans live. Substance value conflicts re-resolve both spans and re-parse locally. Tone re-measures changed segments locally before deciding whether a model call is needed (measured-only dimensions never need one).
4. **Banner, not auto-send.** When the observer reports edits touching open items, the tray shows "3 items may have changed — **Re-check**". Local re-checks run automatically; model re-checks wait for the button (§3.4 rule 3).
5. **Status.** An item becomes `fixed` only when its re-check no longer reproduces it; otherwise it returns to `open` with the reason.

### 3.8 Navigation and vocabulary (ADR-0161)

Route **keys** are unchanged (ribbon arrival mapping and `duplicateNavigationTargets()` keep working); labels and drawer membership change in `routes.ts` data.

| Key | Today's label | v2 label | Drawer group |
| --- | --- | --- | --- |
| `landing` | Home | Home (primary button **Review document**) | home |
| `workspace` (new) | — | **Review document** | Review (first entry) |
| `semantic-review` | Semantic Review | **Review selection** (rewrite a passage to match your style) | Review (last entry) |
| `review` | Deterministic Review | **Style** — opens the workspace on the Style lens | Review |
| `tone` (new) | — | **Tone** — opens the workspace on the Tone lens (drawer entry added with W4.10) | Review |
| `consistency` | Consistency Review | **Substance** — opens the workspace on the Substance lens | Review |
| `profile` | Deterministic Style | **Style profile** | Styles |
| `semantic-style` | Semantic Style | **Tone profile** | Styles |
| `llm-settings` | LLM Settings | **AI providers and features** | Settings |

Side-navigation order under *Review*: **Review document · Style · Tone · Substance · Review selection** (D40: the three lenses stay in the side pane). Lens one-liners used everywhere: **Style — how it is written** · **Tone — how it sounds** · **Substance — what it says**; the drawer shows them as secondary text when the shell supports it (VERIFY in W2.1), otherwise as tooltips and on Home. Home shows one primary button and three status lines (one per lens, each with one action). The setup card lists only what blocks the action the user chose.

### 3.9 The wording ladder: you first, the model last (ADR-0163)

The tool helps the author make the document consistent; it does not rush to write for them. For every issue whose resolution is *wording* (all Tone issues; Substance conflicts that are not typed values), the card works as a ladder with four rungs, revealed in this order:

| Rung | What the author sees | What happens | Model |
| --- | --- | --- | --- |
| **1 Understand** | **Why it differs**, always first and always visible: this passage and what it is compared with, side by side; what differs in plain words ("no qualifying words here; most claims in this section are qualified"); why it matters; confidence in words. Reading needs no action and sends nothing. The only buttons are the author's own: **I'll fix it myself**, **Write a replacement**, **Acknowledge and skip** (Not an issue in the overflow) | — | none |
| **2 Fix it yourself** | *I'll fix it myself*: Go to selects the passage; the pane stays open. When the observer sees an edit there the tray says "1 item may have changed — Re-check" | The author edits in Word; re-check is local first, AI only if needed and under the session grant | none, unless the author presses Re-check for a model dimension |
| **3 Write a replacement** | *Write a replacement* opens a box prefilled with the passage. The author edits or types. **Check my wording** gives an immediate local read-out ("closer to the rest of the document: formality about 62 → 48, target 45–55", approximate; model-only dimensions say "Re-check will ask the AI after you apply") and warns when facts change ("This changes 12 weeks → 14 weeks"). A warning is not a block: the author is the authority, and the revision adapter's own protection still applies. **Apply my replacement** previews before → after, then writes a tracked change | `applyApprovedSemanticRevision` / revision adapter; item → `needsRecheck` | none |
| **4 Ask for a suggestion** | Inside the replacement box only: **Ask for a suggested rewrite**, whose label states the send ("Send this paragraph (≈85 words) to OpenRouter and ask for a suggestion"). First time: inline *Allow* for `semanticOptIn` (recorded, §3.4). The suggestion appears **in the same box as editable text** with the existing preservation summary; the author may edit it, then Apply | `reviewSemanticSelection` with `alignmentTarget`; protected-fact and preservation validation; preview; approval | **yes — only here** |

Rules.
1. Rung 4 is not reachable from the card's first screen: the `suggest` resolution has `parent: "replace"` and renders only inside the replacement panel. A provider-spy test asserts **zero model calls** unless the author has opened the replacement panel and pressed the Ask button.
2. **Acknowledge and skip** is available on every rung.
3. Copy says "differs from", never "wrong" or "error" (extends R:§5.6 language rules).
4. Style corrections and Substance value alignment are exact and deterministic, not model-written, so they are not on the ladder; their preview and the author's choice remain the safeguard. Any future model-written wording joins the ladder at rung 4.
5. The author's replacement text and any suggestion live in memory for the session only; never persisted, never logged.

---

## 4. Decisions

### 4.1 Decision records (new and amended)

R's ADR-0159 (Tone is a bounded model-assisted engine) and ADR-0160 (three-engine ownership and classification) stand as specified in `R:B1.1`. The records below are new. Write them into `docs/decision-log.md` in W1.1 using the repository's ADR format; the condensed forms here carry the substance.

#### ADR-0161: Review workspace, one issue model, one vocabulary
**Status:** Accepted 2026-12-19 (navigation: D40) · **Deciders:** product owner
**Context.** Three engines would otherwise ship as three pages with three card types and three decision vocabularies (F6), and the user would have no single place to see what is left to do.
**Decision.** Add a `workspace` destination hosting Style, Tone and Substance lenses, a shared `ReviewItem` view-model built by per-engine presenters, a shared card shell, a to-fix tray with item status, and the standard decisions *Fix · Go to · Acknowledge and skip · Not an issue · Next*. Style, Tone and Substance **remain individual entries in the side navigation** (D40); each opens the workspace on that lens. Engines keep separate reports (R:D17); nothing is merged or scored.
**Options.** (A) Three independent pages as in R — least change, highest learning cost. (B) One merged findings list — rejected: R:D17/D27 forbid merging incomparable results. (C) Shared shell over separate reports — chosen.
**Consequences.** Easier: learning, progress tracking, related chips, journey tests. Harder: a presenter layer to maintain; the three lens pages must reuse the same components. Revisit: persisting item status across sessions (§4.2 deferral).
**Actions.** W2.3, W2.7, W3.5, W4.10, W5.5, W6.3.

#### ADR-0162: One AI run panel; an affirmative Send action replaces the unchecked per-run box
**Status:** Accepted 2026-12-19 (D32, with the visible consent record) · **Deciders:** product owner (this touches the privacy model)
**Context.** Today an unticked *Allow unredacted evidence* box lets the run start and then silently compare nothing (`indexedEngine.ts:423`); the box is named for redaction that does not exist; R repeats it per engine (F4).
**Decision.** Keep both gates in the engines (persisted feature flag; transient run confirmation). Obtain them in one panel: an inline **Allow** switch for the persisted flag, and a **Send N words and review** button that states destination, model and size and is the only creator of the run confirmation. Re-checks use a session grant bounded to already-disclosed text (§3.4). Every grant and revoke is **recorded** (feature, date, where granted) and shown in Settings, so an inline grant is never invisible. UI copy never says "unredacted".
**Options.** (A) R's unchecked-by-default dialog box per run — safe, but a dead end when ignored and costly in clicks. (B) One-time global "always send" — rejected: removes per-run disclosure. (C) Affirmative button on the disclosure — chosen: same information, same deliberate act, no hidden failure state.
**Consequences.** Easier: first run, repeat runs, Combined. Harder: the panel must be exhaustively tested for "no provider call without both gates". `docs/privacy-security.md` data-flow table is updated in the same batch.
**Actions.** W1.4, W2.2, W4.10, W6.3, W7.3.

#### ADR-0163: Resolution-path invariant; the wording ladder
**Status:** Accepted 2026-12-19 (D33, with the wording ladder) · **Deciders:** product owner (amends R:D10)
**Context.** Findings the user cannot act on erode trust (F1, F2). But a tool that jumps straight to rewriting teaches authors to stop reading *why* something differs, and lets a model write text the author never considered. The owner's condition: explain first, let the author fix it, acknowledge and skip, or supply their own replacement, and only then ask the model.
**Decision.** No issue class ships without (1) at least one resolution that is enabled or carries a reason, (2) a re-check, (3) an *Acknowledge and skip* or *Not an issue* path where intent is plausible. Tone's engine stays advisory and writes nothing. The page presents the **wording ladder** (§3.9): *why it differs* first; then the author's own options — **I'll fix it myself**, **Write a replacement**, **Acknowledge and skip**; only from inside the replacement panel may the author **ask the model for a suggestion**, through the existing semantic rewrite pipeline (protected facts, preservation validation, preview, tracked change) behind `semanticOptIn`, granted inline and recorded.
**Options.** (A) R: advisory only, hand-off last and optional. (B) A one-click *Suggest aligned wording* on the card (the v2.0 design) — rejected by the owner: it skips understanding and the author's own fix. (C) Engine-generated change plans — rejected (R:D30). (D) The ladder — chosen.
**Consequences.** Easier: authors stay in control, issues close with or without the model, model calls fall. Harder: a replacement panel with a local check; `reviewSemanticSelection` needs an optional `alignmentTarget` (a reference excerpt or baseline description, additive, data-delimited in the prompt); VERIFY it can take a passage selected by navigation. D30 stands: no engine mutates Word outside the revision adapter. Substance gains one amendment: after the author decides which statement is correct, it may propose an exact, previewed value alignment (W5.6) through the same reviewed-apply path.
**Actions.** W2.3 (invariant test), W4.11a, W4.11b, W5.5, W5.6.

#### ADR-0164: Substance — class and confidence are separate
**Status:** Accepted 2026-12-19 (D34) · **Deciders:** product owner (amends R:D22/G3)
**Context.** G3 corroboration needs a distinct provider/model; most users have one (F8), so the *Conflict* class would never appear for them.
**Decision.** Use the table in §3.6. G1 and G2 remain hard gates. Corroboration moves from *gate* to *confidence*, and a same-model self-consistency pass (evidence-only prompt, reversed order) is a noise filter that may support a Conflict at moderate confidence, labelled as such. Nothing is called independent.
**Options.** (A) R: distinct model required. (B) Drop confirmation — loses the order-sensitivity filter. (C) Tiered confidence — chosen.
**Consequences.** More conflicts visible; precision protected by G1/G2 and the filter; the calibration headline (conflict precision) is reported **by confidence tier** (W7.1) so over-eager tiers are visible.
**Actions.** W5.3, W5.4, W5.9, W7.1.

#### ADR-0165: Vertical-slice delivery
**Status:** Accepted with the plan · **Decision.** Order: (1) friction and workspace on today's engines; (2) Style with its UI per family; (3) Tone with its fix path; (4) Substance gates, actions and re-check; (5) Combined completion; (6) calibration and release. A phase is releasable when its journey tests pass.
**Consequences.** The first user-visible improvement lands in Phase 2 instead of after ~25 batches; later batches reuse the shell instead of inventing UI.

#### ADR-0166: Tone — document-first baseline, tiers, Quick/Full
**Status:** Accepted 2026-12-19 (D36) · **Decision.** §3.5. **Supersedes** R:D12's per-run three-mode choice; presets and profile become overlays/fallbacks.
**Consequences.** Zero configuration for a first run; the core principle (the document consistent with itself) is the default lens; compliance with a profile is additive.

#### ADR-0167: Session caches and session grants for re-check
**Status:** Accepted with the plan · **Decision.** §3.7 and §3.4 rule 3. Caches are in memory, keyed by text hash and versions, cleared on consent revoke, document switch and disposal; never persisted; never logged.

### 4.2 Register of R's decisions

| Decision | v2 |
| --- | --- |
| D1, D3, D4, D5, D6, D8, D9, D11, D13, D14, D15, D16, D17, D18, D19, D20, D23, D24, D25, D26, D27, D28, D29 | **Kept as in R** |
| D2 spelling lexicon | **Approved 2026-12-19** (§4.3) |
| D7 tone consent (two gates, fresh unchecked box) | **Changed** → ADR-0162 (both gates kept; one panel) |
| D10 Tone advisory; optional hand-off | **Changed** → ADR-0163 (the engine stays advisory; the page offers the wording ladder) |
| D12 three baseline modes per run | **Superseded** → ADR-0166 |
| D21 review items are content, not executable actions | **Kept for the engine contract**; the workspace derives resolution options from capabilities (§3.2) |
| D22 verification gates | **Amended** → ADR-0164 (G3 becomes confidence) |
| D30 no autonomous rewriting | **Kept**; restated: no engine mutates Word; every proposal is previewed and approved; all writes go through the existing revision adapter |
| New: D31 workspace/item model · D32 run panel · D33 resolution invariant · D34 class vs confidence · D35 vertical slices · D36 document-first baseline · D37 session caches · D38 new local Style families (S10 internal references, S1b hyphenation/compounds, S4b serial comma) · D40 navigation relabels (§3.8) | ADR-0161…0167 and W3.x |
| **Deferred (with trigger):** persisted decision keys (hash-only, per document lineage, so *Acknowledge and skip* survives closing the pane) | Trigger: owner reports repeated re-triage across sessions. Design note: key = hash(engine + class + normalised evidence hashes); no text stored; may live in document custom properties so it travels with the file (VERIFY host support) |

### 4.3 Owner decisions (recorded 2026-12-19)

W0.1 writes these into `plans/decisions.md`. Nothing is pending; any later decision follows the §0.4 rule.

| ID | Decision | Outcome | Amendment folded into this plan |
| --- | --- | --- | --- |
| **D2** | Revise ADR-0154: closed spelling and hyphenation variant lexicon, `enforceLocale` default `false` | **Approved** | None. W3.8 and the ADR-0154 revision are unconditional |
| **D32** | ADR-0162 affirmative Send action and inline consent | **Approved** | Inline consent must be noted visibly: the **consent record** shown in Settings (§3.4 rule 5, W1.4) |
| **D33** | ADR-0163 Tone rewrite through the existing pipeline | **Approved with conditions** | The **wording ladder** (§3.9): why it differs first; the author can fix it themselves, acknowledge and skip, or write their own replacement; only then is a model suggestion requested. W4.11 is split into W4.11a (rungs 1–3, no model) and W4.11b (rung 4) |
| **D34** | ADR-0164 confidence tiers | **Approved** | None |
| **D36** | ADR-0166 document-first baseline and tiers | **Approved** | None |
| **D40** | Navigation relabels | **Approved with an amendment** | Style, Tone and Substance **stay in the side navigation pane** (§3.8) |

---

## 5. Architecture, boundaries and budgets

### 5.1 New and changed modules

```text
src/analysis/structure/           R:§4 — plus {nodeId, textHash} per block for change detection (W2.5)
src/analysis/tone/**              R:§4
src/analysis/combined/**          R:§4 (coordinator and related links only)
src/rules/variants/**             R:§4
src/analysis/consistency/verification/**        R:B4.3 (G3 per ADR-0164)
src/analysis/consistency/alignment/valueAlignment.ts   NEW — value alignment proposals (W5.6)
src/shared/utils/{boundedPool,providerCallScheduler}.ts  moved to W1.6
src/taskpane/workspace/                          NEW
  reviewItem.ts  resolutions.ts  statuses.ts  queueStore.ts
  presenters/{styleItems,toneItems,substanceItems}.ts
  recheck/{changedBlocks,recheckCoordinator,sessionGrant}.ts
  components/{RunPanel,ToFixTray,ReviewItemCard,ResolutionBar,PassagePair,CoverageNotice,RelatedChips,ReviewLog}.tsx
  pages/ReviewWorkspace.tsx
```

Boundary scopes (ESLint, `W1.5`): `workspace/presenters` may import analysis report **types**, `core/domain` and `shared`; no `ai/**`, no `word/**`. `workspace/recheck` may import analysis entry points and `word/documentReader`; providers arrive only as injected, already-scheduled providers. `workspace/components` may not import analysis engines. R's scopes for `tone`, `structure`, `combined`, `rules/variants` stand.

### 5.2 State and persistence

Only `toneReviewConsent` is added (state v16, key `ToneForge.State.v16`, migration sets `false`) — as in `R:B1.4`. Workspace state, caches, grants and item status are in memory. Style's persisted ignores are unchanged.

### 5.3 Budgets (R:§2.4 stands; additions)

| Stage | Budget (median, 2× tolerance, synthetic 50,000-word fixture) |
| --- | --- |
| Style first findings after *Review* | existing deterministic run + 25% |
| Presenters, 500 items | ≤ 50 ms |
| Queue filter/sort, 500 items | ≤ 16 ms |
| Changed-block diff, 50,000 words | ≤ 30 ms (hashes computed once during structure build) |
| Local re-check (one Style group or one Substance value pair) | ≤ 300 ms |
| Model-bound wall clock | `rounds = ceil(batches / concurrency)`; `≈ rounds × p50 latency + adjudication rounds`; shown in preflight; measured against the estimate in W7.2 |
| Initial bundle | ≤ B0 baseline + 1 KiB per UI batch and under the 720 KiB cap; workspace, tone, combined are lazy chunks |

### 5.4 Test strategy additions

1. **Journey tests** (`tests/journeys/J1…J7.test.tsx`): drive the real components with scripted providers and a fake host, counting user events against the §2.1 targets. Exceeding a target fails the test; raising a target needs an owner note.
2. **No-dead-ends test** over every presenter (§3.3).
3. **Consent matrix test**: every engine × {flag off, flag on} × {no Send, Send} × {provider present, absent}; a provider spy must stay at zero calls unless flag on **and** Send.
4. **Banned-terms test** extended to the drawer, Home, run panel, tray and every card (terms: `deterministic`, `semantic` (as nav), `baseline`, `dimension`, `adjudication`, `fingerprint`, `cluster`, `C1`–`C10`, `E-`, `D-`, `unredacted`).
5. **Re-check tests**: edit one paragraph → only that segment/statement is re-sent (provider spy sees the changed text only); unchanged items keep status; a fixed item becomes `fixed` only through a re-check.
6. **Ladder and consent-record tests**: a provider spy proves no model call before the replacement panel is opened and Ask is pressed; the Ask control never renders outside the panel; every inline grant appears in Settings with date and place; revoke clears the line and aborts work.

---

## 6. Batches

Format: **Goal · Depends · Read first · Create · Modify · Steps · Tests · Gate · Commit**. "Spec: R:Bx.y" = implement R's batch plus the deltas here. The §0.2 loop is part of every gate.

### Phase 0 — Baseline and guard rails

#### W0.1 — Baseline, ledger, decisions, plan registration
- **Goal.** Record real evidence, register the plan, and create the files the agent protocol depends on. **Spec: R:B0.1**, plus the deltas.
- **Depends.** none.
- **Create.** `plans/archive/toneforge-three-engine-implementation-plan-reviewed.md` (verbatim R); `plans/toneforge-three-engine-implementation-plan-v2.md` (verbatim this plan); `plans/decisions.md` (pre-recorded from §4.3, each dated 2026-12-19: D2 approved; D32 approved with the visible consent record; D33 approved with the wording ladder; D34 approved; D36 approved; D40 approved with the lenses kept in the side navigation); `plans/three-engine-progress.md`; `plans/three-engine-deviations.md`; `docs/three-engine-baseline.md`; `docs/three-engine-coverage-matrix.md`. (`plans/` and `docs/perf-baselines.md` already exist in the repository; append to the latter, do not recreate it.)
- **Modify.** `ROADMAP.md` (ledger row `TF-3E`, `NOT STARTED`); `docs/project-state.md` (evidence entry).
- **Deltas.** (1) Commands run only on Node ≥ 26 / npm ≥ 12; otherwise record `not run (toolchain)`. (2) Record the **current** step counts for J1–J3 in the baseline (§2.1) as read from source, so later journey tests have a before-picture. (3) Resolve R:B0.1 step-5 VERIFY items (a)–(f) **and**: (g) how `PaneRouter.tsx` lifts and holds the consistency report and how a second lifted store would be mounted; (h) how Deterministic Review invokes reviewed-apply and its confirmation (reuse in W3.5); (i) the default of tracked editing; (j) whether the deterministic engine can run with **no** `ProfileRecord` — find the minimal default `StyleProfile`, and which registered rules declare **no** `profilePaths` (profile-free rules, for W2.4); (k) whether `reviewSemanticSelection` and `applyApprovedSemanticRevision` can act on a passage selected by `navigateToFinding` (anchor from `readSelectionScope`); (l) extraction batch size and whether `batchExtractor.ts` is sequential; (m) whether the value normalisers expose matched text spans (for W5.6); (n) where `semanticOptIn` is written and its inline-grant feasibility.
- **Tests.** none (`npm run docs:validate`). **Gate.** Baseline contains only commands that were run. **Commit.** `docs(docs): record three-engine baseline, ledger and owner decisions`

#### W0.2 — File-size guard
**Spec: R:B0.2**, unchanged. **Commit.** `build(config): add file size guard to the verification graph`

#### W0.3 — Synthetic documents, performance helpers, edit simulation
**Spec: R:B0.3**. Delta: `tests/helpers/syntheticDocument.ts` also exports `editBlock(doc, index, newText)` returning a new snapshot with only that block changed (for re-check tests), and `tests/helpers/journey.ts` exports `countUserEvents(user)` wrapping `@testing-library/user-event` so journey tests can assert action counts. **Commit.** `test(test): add synthetic documents, perf helpers and journey counters`

### Phase 1 — Decisions, contracts, consent, shared utilities

#### W1.1 — Identity, ADRs, ownership documentation
**Spec: R:B1.1.** Delta: also write ADR-0161…0167 from §4.1 (statuses as in §4.1 — the ADRs behind D2, D32, D33, D34, D36 and D40 are `Accepted`); ADR-0154 **is** revised (D2 approved). `docs/three-engine-ownership.md` gains the lens one-liners (§3.8) and the resolution-path matrix (§3.3). **Commit.** `docs(docs): add tone, workspace and consent decisions`

#### W1.2 — Style finding classification
**Spec: R:B1.2**, unchanged. **Commit.** `feat(core): classify deterministic findings as policy or internal`

#### W1.3 — Tone contracts and dimension registry
**Spec: R:B1.3.** Deltas: registry entries carry `surface: "issue" | "minor" | "descriptive"` per §3.5 (test asserts the exact tier table); `ToneReviewRequest` has **no** `baselineMode`; it has `scope: "quick" | "full"`, optional `presetId`, and `overlay: { profile: boolean }`; `ToneIssue.classification` values unchanged but the issue carries `comparedWith: "document" | "profile"`. **Commit.** `feat(analysis): add tone contracts and dimension registry`

#### W1.4 — Tone consent (state v16) and AI features panel
**Spec: R:B1.4.** Deltas: (1) the global settings page is **AI providers and features** (rename per §3.8) and gains one **AI features** section listing each feature (Selected-text review, Substance, Tone), its persisted flag, what it sends, and a link to the data-flow statement; (2) one writer, `grantFeatureConsent(feature)` / `revokeFeatureConsent(feature)` in `src/taskpane/settings/aiConsentActions.ts`, each writing **only** the named flag — used by the settings panel and by the run panel; (3) the disclosure copy lives in one copy module so the panel and settings cannot drift; (4) **consent record** (D32 amendment): `src/core/state/aiConsentRecord.ts` defines `AiConsentRecordSchema` — per feature (`semanticReview`, `consistencyReview`, `toneReview`) the latest `{ action: "granted" | "revoked", at: ISO datetime, via: "settings" | "run-panel" }`, optional with default `{}`, added to the persisted settings in the same v16 migration (migration sets `{}`; flags already on read "Allowed (date not recorded)"). `grantFeatureConsent`/`revokeFeatureConsent` take `via` and write flag and record together. The AI features section shows each feature's record line ("Tone review — allowed from the Review panel on 19 Dec 2026") with a **Revoke** button, and the run panel shows the same line. The record is **never a gate** (the boolean flags remain the gate), holds no document text, and wiring edits to `persistence.ts`/`migration.ts` stay ≤ 15 lines. **Tests** add: granting one flag never changes another; revoke aborts active work for that feature; a grant from the run panel writes `via: "run-panel"` and shows in Settings; revoke writes the record and the line; v15 migration yields `{}`; an engine still refuses when the flag is false even if the record says granted; `docs/privacy-security.md` documents the record. **Commit.** `feat(settings): add tone consent, v16 state and AI features panel`

#### W1.5 — ESLint boundaries
**Spec: R:B1.5** plus the §5.1 scopes for `taskpane/workspace/{presenters,recheck,components}`. **Commit.** `build(config): add lint boundaries for tone, structure, combined and workspace`

#### W1.6 — Bounded pool and provider call scheduler (moved forward from R:B3.6)
- **Goal.** Shared concurrency primitives are available to Substance extraction (W2.6) before Tone exists.
- **Depends.** W1.5. **Read first.** `src/analysis/consistency/extraction/batchExtractor.ts`, `src/ai/providers/{LlmProvider,retry}.ts`.
- **Create.** `src/shared/utils/{boundedPool,providerCallScheduler,sessionCache}.ts`; tests under `tests/unit/shared/utils/`.
- **Steps.** `runPool(tasks, {concurrency, signal})` and `createProviderCallScheduler` / `withScheduledProvider` exactly as `R:B3.6` steps 3–4 (FIFO, abort-aware, one permit per `complete()`, released in `finally`, never wrap twice). New: `createSessionCache<K, V>({maxEntries, now})` — bounded in-memory LRU with `get/set/clear/size`, no persistence, no logging of keys or values; used by W2.6 and W4.5.
- **Tests.** As R:B3.6 for pool/scheduler (ordering with out-of-order completion, abort, retry reacquires a permit, backoff holds none); cache: LRU eviction, `clear`, no `localStorage`/`console` access (spy).
- **Gate.** Imports only `shared`. **Commit.** `feat(shared): add bounded pool, provider call scheduler and session cache`

### Phase 2 — Workspace and friction fixes on the existing engines

*Phase gate:* journey tests J1 and J2 pass; the dead-end is gone; `npm run verify` green. This is the first release candidate and the first thing the user sees.

#### W2.1 — Navigation, labels and Home
- **Goal.** Plain-language navigation and a single obvious start (F6). Releasable on its own.
- **Depends.** W0.1. **Read first.** `src/taskpane/routes.ts`, `pages/Home.tsx`, `pages/homeState.ts`, `setupStatus.ts`, `docs/ui-copy-audit.md`, the routes tests (VERIFY names with `grep -rln "ROUTES" tests`).
- **Modify.** `routes.ts` — relabel existing keys per §3.8 (`semantic-review` → "Review selection", `profile` → "Style profile", `semantic-style` → "Tone profile", `llm-settings` → "AI providers and features"); relabel `review` → "Style" and `consistency` → "Substance"; both **stay in the drawer permanently** (D40), as does `tone` once W4.10 adds it. Check whether the drawer can show the one-line lens descriptions as secondary text (otherwise tooltips and Home). `Home.tsx`, `homeState.ts` — one primary button **Review document** (targets `review` until W2.7), three status lines (Style, Tone, Substance with one-line descriptions), a secondary "Review selection". The setup card lists only items that block the chosen action. `docs/ui-copy-audit.md`.
- **Tests.** `duplicateNavigationTargets()` passes; ribbon arrival mapping unchanged; banned-terms test over drawer labels and Home (`deterministic`, `semantic` as nav labels, `baseline`, …); Home render per state.
- **Gate.** Route keys unchanged. **Commit.** `feat(ui): use plain-language navigation and a single review entry on Home`

#### W2.2 — AI run panel and inline consent; fix the Substance dead end
- **Goal.** ADR-0162 on the one engine that exists today (F4). Releasable on its own.
- **Depends.** W1.4, W2.1. **Read first.** `pages/ConsistencyReview.tsx`, `components/AiReviewSection.tsx`, `components/ConsistencyReviewPreflight.tsx`, `analysis/consistency/preflight.ts`, `settings/aiConsentActions.ts` (W1.4), `settings/providerComposition.ts`.
- **Create.** `src/taskpane/workspace/components/RunPanel.tsx` (≤ 300); `workspace/runPanelModel.ts` (pure state machine for the §3.4 states); `workspace/runConfirmation.ts` (`mintRunConfirmation({runId, revision, provider, model, scopeHash})` — callable **only** from the Send handler; returns an opaque object the run requires); tests.
- **Modify.** `ConsistencyReview.tsx` — replace the preflight/checkbox flow with `RunPanel`; the page passes `allowUnredacted: confirmation !== null` into the unchanged engine request. Remove the checkbox; keep `buildPreflight` for sizes. `AiReviewSection.tsx` keeps only what the page still uses (or is deleted if unused, with its tests moved).
- **Behaviour.** §3.4 table. States derive from `(flag, provider, running)`; the primary button is always the next real step. First time: inline **Allow** → **Send N words and review**. Connect link opens LLM Settings with a return path. The inline **Allow** writes the consent record (`via: "run-panel"`, W1.4) and the panel shows "Allowed on <date> · Manage in Settings"; the run never starts as a no-op.
- **Tests.** Provider spy: zero calls unless flag on **and** Send; the inline Allow writes a consent record that Settings displays; Send always starts extraction (no "Extraction was skipped" path reachable from the UI); copy contains no "unredacted"; revoke mid-run aborts and clears; preflight sends nothing; J2 ≤ 4 actions first time, ≤ 2 repeat; keyboard and `aria-live` progress; existing consistency engine tests unchanged.
- **Gate.** `disclosureGuards`, `oneTaskpane`, `noNewLegacyCss` guards pass; initial bundle within 1 KiB. **Commit.** `feat(ui): add one AI run panel and fix the consistency review dead end`

#### W2.3 — Review item model, queue store and card shell
- **Goal.** The shared model and components of §3.2 with no engine wired in yet.
- **Depends.** W1.5. **Read first.** `components/FindingDetail.tsx`, `components/common/*`, `shell/announcementContext`, `docs/ux-state-matrix.md`, `R:§5.6` (card anatomy).
- **Create.** `workspace/{reviewItem,resolutions,statuses,queueStore}.ts`; `workspace/components/{ReviewItemCard,ResolutionBar,PassagePair,ToFixTray,ReviewLog,CoverageNotice}.tsx` (each ≤ 250); `tests/unit/workspace/`.
- **Behaviour.** `ReviewItemSchema` (Zod) refines the invariants: ≥ 1 resolution, each disabled one has `disabledReason`, `apply`/`replace`/`suggest` have `preview`, a `suggest` resolution declares `parent: "replace"`, `recheck` present. `createWorkspaceStore()` (external store for `useSyncExternalStore`; no module singleton): `setItems(engine, items)` preserves status of items whose `key` persists, `setStatus`, `nextOpen`, filters by engine/section/priority/status, counts (`open`, `resolved` = fixed+kept+notAnIssue), progress writes throttled to 100 ms, `dispose`. `ReviewItemCard`: one expanded at a time; headline, `PassagePair` (side by side; stacked under 360 px width), why it matters, `ResolutionBar` (primary first; standard decisions), related chips slot, details collapsed; priority and confidence as words with icons; reading-order keyboard flow; announcements through the shell announcer. `ReviewLog` produces plain text (counts, then each item: headline, location, status, note) for *Copy log*.
- **Tests.** Invariant refinement rejects dead ends; store transitions, status preservation across `setItems`, `nextOpen` wraps, throttle; card renders every status; keyboard order; copy text; **no-dead-ends harness** (`tests/helpers/noDeadEnds.ts`) exported for the presenter batches.
- **Gate.** Components not mounted yet; initial bundle unchanged. **Commit.** `feat(ui): add review item model, queue store and shared card shell`

#### W2.4 — Style with no setup, and the Style presenter
- **Goal.** J1 in one click (F7).
- **Depends.** W2.3. **Read first.** `pages/ReviewWithoutProfile.tsx`, the `PaneRouter.tsx` branch that selects it (`grep -n ReviewWithoutProfile`), `analysis/deterministic/{ruleRegistry,deterministicReviewEngine}.ts`, `core/domain/{StyleProfile,ResolvedPolicy}.ts`, B0.1's answer to (j).
- **Create.** `src/analysis/deterministic/documentOnlyPolicy.ts` (≤ 150): `documentOnlyPolicy()` returns a resolved policy using the minimal default profile plus an **allowlist of profile-free rules** (those registered with no `profilePaths`; plus, as they land, every `language/variant*` rule and `formatting/peerConsistency` — registered with `requiresProfile: false`); `workspace/presenters/styleItems.ts` (≤ 300): turns deterministic findings/groups into `ReviewItem`s whose resolutions **delegate to the existing handlers** (accept, accept-all-of-type, skip, ignore) via injected callbacks; `recheck: {mode: "live"}`; tests.
- **Modify.** The `PaneRouter.tsx` branch (≤ 15 lines): with no active profile, run the review with `documentOnlyPolicy()` and render `DeterministicReview` plus a non-blocking banner *"Showing consistency checks only. Create a style profile to also check against your house style."* with a button to **Style profile**. `ReviewWithoutProfile.tsx` is retained only for hosts where the document cannot be read (its message updated) or removed with its tests (record which).
- **Behaviour.** Rules that need a profile expectation never run under the document-only policy; coverage states which rule groups were skipped and why. A profile present ⇒ behaviour unchanged.
- **Tests.** No profile ⇒ findings from profile-free rules and **no** policy rule fires; profile present ⇒ the existing deterministic suite is unchanged; presenter output passes the no-dead-ends harness; J1 ≤ 1 action.
- **Gate.** Existing deterministic tests unchanged. **Commit.** `feat(analysis): review without a profile using document-only checks`

#### W2.5 — Shared document structure with change detection
**Spec: R:B3.1.** Deltas: every block records `textHash` (`hashText` of the exact eligible text); export `diffBlocks(previous, next): { changed, added, removed }` keyed by `nodeId` then by position fallback; perf test ≤ 30 ms for 50,000 words. `buildConsistencyDocument(snapshot)` parity is proven here; the page switch happens in W2.6. **Commit.** `feat(analysis): add shared document structure module with change detection`

#### W2.6 — Concurrent, cached Substance extraction
- **Goal.** Speed and cheap re-runs for the engine that exists today (F13, F3).
- **Depends.** W1.6, W2.5. **Spec: R:B6.3**, plus: extraction results cached per batch in a `SessionCache` keyed by `hash(batch text) + prompt/schema version + provider + model`; `ConsistencyRunOptions.cache?`; `ConsistencyReview` switches to `buildConsistencyDocument(snapshot)`; batches run through `runPool` with `CONSISTENCY_EXTRACTION_CONCURRENCY` (initial 2) and the scheduled provider; results merged in batch order; the cache is cleared on consent revoke, document switch and disposal.
- **Tests.** Identical `ExtractionResult` for concurrency 1 and 3 under randomised delays; cache hit makes **zero** provider calls; a one-paragraph edit re-extracts only its batch (provider spy); abort stops scheduling; no document text in storage/logs; existing extraction tests unchanged.
- **Gate.** No new check ID. **Commit.** `perf(analysis): extract claims concurrently with a session cache`

#### W2.7 — Substance in the shared shell, and the workspace page v1
Split into two commits.

**W2.7a — Substance presenter and decisions.**
- **Depends.** W2.2, W2.3, W2.6. **Read first.** `components/ConsistencyReviewResults.tsx`, `analysis/consistency/{grouping,issues,bridge}.ts`, `taskpane/findingNavigation.ts`.
- **Create.** `workspace/presenters/substanceItems.ts` (≤ 300); tests.
- **Behaviour.** One item per `ConsistencyIssueGroup`. Resolutions (R:B4.5 (3)–(5), now as shell actions): **Decide which is correct** → options *Statement A*, *Statement B*, *Neither: investigate* (stays open, with a note), *Not a conflict* (status `notAnIssue`, reason captured); choosing A or B marks the other statement as a to-fix item with *Go to*; **Go to** uses `findingNavigation`; *Acknowledge and skip*; *Copy summary* (both statements, locations, what was checked). `recheck: {mode: "local"}` re-runs the cached engine for changed statements until W5.7 specialises it. The advisory sentence "never change the document" stays until W5.6.
- **Tests.** No-dead-ends harness; decision flow; copy output; unlocatable issue shows the existing note and disables *Go to* with a reason.
- **Commit.** `feat(ui): present consistency issues as decisions in the shared card shell`

**W2.7b — Review workspace page v1.**
- **Depends.** W2.4, W2.7a. **Read first.** `routes.ts`, `PaneRouter.tsx` (lazy-import and lifted-state patterns only, via `sed -n`), `pages/Home.tsx`.
- **Create.** `workspace/pages/ReviewWorkspace.tsx` (≤ 300); `workspace/WorkspaceStoreProvider.tsx` (one store per mounted router via lazy `useState` initialiser; imports no engine modules); tests.
- **Modify.** `routes.ts` (`workspace` destination, label **Review document**, group `review`; `review`, `consistency` (and later `tone`) **stay in the drawer** as the Style, Substance and Tone entries and open the workspace on that lens, with `workspace` as the first entry of the group (order: Review document · Style · Tone · Substance · Review selection)); `PaneRouter.tsx` (lazy import, case, provider wrapper — ≤ 15 lines); `Home.tsx` (primary button → `workspace`).
- **Behaviour.** §3.1 with two lenses live: Run panel (Style on; Substance optional), to-fix tray with progress and *Copy log*, one-card-at-a-time queue, coverage notices per lens, stale handling via `diffBlocks` (banner "N items may have changed — Re-check"; local re-checks automatic). Style results render immediately; Substance results join when ready. Cancelling Substance never removes Style items.
- **Tests.** J1 ≤ 1; J2 ≤ 4/≤ 2; J6 (decision half); state matrix (nothing runnable, running, partial failure, complete, stale, cancelled); guards; bundle +≤ 1 KiB and `workspace` is its own lazy chunk; navigating away and back keeps the store.
- **Gate (phase).** Journey tests J1, J2 pass; `npm run verify`. **Commit.** `feat(ui): add review workspace with style and substance lenses`

### Phase 3 — Style engine (internal consistency alongside policy compliance)

Common rules: every `R:B2.x` rule and adapter requirement (R "Common rules for every B2.x batch") applies. New rules register `requiresProfile: false` unless they need a profile expectation, so the document-only policy (W2.4) picks them up automatically. Every family adds its settings descriptor to `StyleVariantSettings` and its coverage-matrix row. Order is by user value: units/numbers/typography first so the card UX is exercised early.

| Batch | Spec | Deltas | Commit |
| --- | --- | --- | --- |
| **W3.1** Variant kit | R:B2.1 | `VariantGroupSummary` gains additive `safeOneClick: boolean` (adapter renders exactly **and** family is low-risk **and** every finding has a `safeBatchKey`); presenter reads it | `feat(rules): add variant tally, dominance and group summary kit` |
| **W3.2** Variants wiring | R:B2.3 (renamed "variants wiring") | Spelling arrives in W3.8 (D2 approved); rules register `requiresProfile: false` | `feat(rules): wire approved variant families into deterministic review` |
| **W3.3** Units, then numbers/dates | R:B2.8, then R:B2.7 | Two commits | `feat(rules): add unit presentation mixing detection` · `feat(rules): add number and date format mixing detection` |
| **W3.4** Typography and serial comma | R:B2.6 | **S4b serial comma** (below) | `feat(rules): add punctuation, typography and serial comma mixing detection` |
| **W3.5** Resolutions and decision cards in the shell | R:B2.12 + R:B2.13 | Full spec below | `feat(ui): fix style groups from decision cards in the review workspace` |
| **W3.6** Capitalisation, abbreviations | R:B2.4, R:B2.5 | Two commits | as R |
| **W3.7** Profile adoption | R:B2.14 (first half) | `update_profile` available from the card and the document summary; unavailable reason text exact | `feat(core): adopt document conventions into the style profile` |
| **W3.8** Spelling and hyphenation | R:B2.2 + **S1b** (below) | D2 approved 2026-12-19; includes the ADR-0154 revision | `feat(rules): add closed-lexicon spelling and compound variant detection` |
| **W3.9** Formatting peers | R:B2.9 | — | `feat(formatting): add peer consistency detection` |
| **W3.10** Citations, usage conventions | R:B2.10, R:B2.11 | Two commits | as R |
| **W3.11** Internal references | **new**, below | — | `feat(rules): add internal reference integrity checks` |
| **W3.12** Style phase close | R:B2.14 (second half) | Final coverage matrix; style budgets; journey tests J1, J4 | `test(rules): close the style phase with coverage and budgets` |

#### W3.5 — Resolutions and decision cards in the shell
- **Goal.** J4: one click for exact, safe groups; two or three for decisions.
- **Depends.** W3.1, W3.3, W2.7b. **Read first.** `R:B2.12`, `R:B2.13`, `workspace/presenters/styleItems.ts`, B0.1's answers to (h) and (i), `components/FindingDetailOverlay.tsx`.
- **Create.** `src/rules/variants/resolutions.ts` (R:B2.12); `workspace/presenters/styleGroupItems.ts` (≤ 300); `workspace/components/StyleDocumentSummary.tsx` (R:B2.13 summary, ≤ 250); tests.
- **Behaviour (deltas to R:B2.13).** (1) Group cards render through `ReviewItemCard`; the *Document style summary* sits above the Style lens queue. (2) **Preselection rule:** a group whose profile expectation is `single(form)`, whose resolution is exact-render and whose findings carry `safeBatchKey` has **Change N to match your profile** as the primary, preselected action; `profile_conflict`, `no_dominant` and `mixed`-with-silent-profile groups preselect **nothing** and require a choice (R:D5). (3) `safeOneClick` groups apply with one press: with tracked editing on, the apply runs through the existing reviewed-apply path and ends in a toast "Changed 14 occurrences (tracked). Review in Word's Review tab"; with tracked editing off, one confirmation step is shown because Word's undo is not guaranteed (VERIFY via B0.1 (i)). (4) The preview (before → after, with location) is always one press away and the manual-edit list is shown. (5) After apply, affected rules re-run (live) and the item becomes `fixed` only when the group is `consistent`. (6) Exempt occurrences summarised with reasons; no rule IDs outside Details.
- **Tests.** Counts and `expected` for every option on every shipped family; preselection rule both ways; one-click apply (reviewed-apply mocked) and the tracked-off confirmation; manual list; no-dead-ends harness; keyboard; J4 ≤ 1 (safe) / ≤ 3; bundle +≤ 1 KiB.
- **Gate.** `R:B2.13` guards. **Commit.** as table.

#### S4b — serial comma (inside W3.4)
`variants.punctuation.serialComma` counts simple three-or-more-item series joined by a closed conjunction list (`and`, `or`) as *serial* (`a, b, and c`) vs *non-serial* (`a, b and c`). Items are single tokens or short noun phrases (≤ 4 words, no verbs from a closed finite-verb list, no commas inside). Quoted ranges and code-like text exempt. Reports `possible_inconsistency` only (the heuristic cannot prove a series), needs ≥ 2 occurrences of each form, never `policy_violation` unless the profile declares the preference (VERIFY the existing list-punctuation profile fields). Tests: positive/negative series, clauses misread as series (negative), quoted exemption. Perf ≤ 30 ms on the fixture.

#### S1b — hyphenation and compound variants (inside W3.8)
Closed pair list with the same admission criteria as R:B2.2 (both forms standard, same meaning and part of speech, not a technical term, not noun/verb-alternating): e.g. `email/e-mail`, `online/on-line`, `website/web site`, `database/data base`, `cooperate/co-operate`, `coordinate/co-ordinate`, `policymaker/policy maker`. Excluded by test: pairs where the hyphen changes meaning (`resign/re-sign`, `recover/re-cover`, `coop/co-op`). One `Map<lowercaseSurface, …>` built at load; exact-render adapter (counterpart lookup with case preservation); internal-only unless `enforceLocale` policy is set. Covered by D2 (approved).

#### W3.11 — Internal references (new)
- **Goal.** Catch "see section 5.3" where no 5.3 exists, duplicated or skipped figure/table numbers — local, exact, no model (F14).
- **Depends.** W2.5, W3.2. **Read first.** `src/analysis/structure/*`, `rules/protection.ts` (`detectQuotedRanges`), `analysis/deterministic/ruleRegistry.ts` (`integrity/*` precedent; VERIFY a new `integrity/` rule ID is accepted by `groupOf`), `rules/language.ts` (`language/abbreviations` for style of closed patterns).
- **Create.** `src/rules/integrity/internalReferences.ts` (≤ 350, split `referencePatterns.ts` if needed); tests.
- **Rule.** `integrity/internalReferences`, category `integrity.reference`, requires no profile.
- **Behaviour.** One pass over structure blocks with module-scope regexes. **Targets:** typed heading numbers (`1`, `1.2`, `A.`, `(a)`, `Appendix B`, `Schedule 3`) from heading text; typed caption labels (`Figure|Table|Chart|Plate n`) at caption starts. **References:** a closed pattern of reference words (`section|paragraph|para.|clause|appendix|schedule|figure|table|chart`) followed by a label or range (`4 to 6`, `4–6`, `4 and 5`). **Findings:** a reference with no target → `possible_inconsistency` "Section 5.3 is mentioned but no heading numbered 5.3 was found" (never `internal_inconsistency`: the target may be auto-numbered); duplicate target labels; gaps in a typed sequence of one kind (Figure 1, 2, 4). **Inert when** the document has no typed numbering of that kind (coverage says "no typed section numbers found; reference checks skipped"). **Exempt:** quoted ranges; references followed within three tokens by `of the`, `of <Capitalised>` or `in the <Capitalised>` (external documents); field-code or auto-numbered content the snapshot cannot see (counted as unsupported). **Hint:** when a missing label differs from exactly one existing label by one trailing digit, add a "Did you mean 5.2?" hint in Details; never a correction.
- **Tests.** Each target and reference form; ranges; external-document exemption; inert case; duplicates; gaps; hint only when unique; quoted exemption; perf ≤ 50 ms on the 50,000-word fixture; coverage-matrix row.
- **Gate.** Rule ID registered with declared (empty) profile paths; registry audit passes. **Commit.** as table.

### Phase 4 — Tone engine

Common rules: `R:Phase 3 common rules` (constants in one file, linear local stages, verbatim-excerpt validation, document text is data with an injection test) apply. Everything that reaches the user goes through the shell and the run panel; there is no separate consent UI.

| Batch | Spec | Deltas | Commit |
| --- | --- | --- | --- |
| **W4.1** Section function | R:B3.2 | — | `feat(analysis): classify section function from headings` |
| **W4.2** Measured features | R:B3.3 | — | `feat(analysis): add measured tone features` |
| **W4.3** Measured dimensions | R:B3.4 | — | `feat(analysis): map measured features to tone dimensions` |
| **W4.4** Segmenter, batcher, preflight | R:B3.5 | Quick/Full: `TONE_MAX_SEGMENTS_FULL` (initial 600); preflight returns **both** estimates and chooses Quick as default only when the document exceeds the Quick cap; formula shown (§5.3) | `feat(analysis): segment and batch tone review input` |
| **W4.5** Stage 1 profiling | R:B3.6 **without** pool/scheduler (W1.6) | Cache is a `SessionCache` (W1.6); key includes registry/prompt/schema versions, provider, model | `feat(analysis): profile tone segments with bounded concurrent model calls` |
| **W4.6** Aggregation and baseline | R:B3.7 | **Document-first** (ADR-0166): below | `feat(analysis): aggregate tone profiles and resolve document-first baselines` |
| **W4.7** Comparison, departures, severity | R:B3.8 | Tiers: only `issue` surface raises issues; `minor` needs ≥ 3 sections; `descriptive` feeds the section strip only; both comparison targets (`document`, `profile`) supported | `feat(analysis): detect tone departures against the document and profile` |
| **W4.8** Adjudication and engine | R:B3.9 | `runToneReview` takes `scope`, `cache`, and optional `reuse: { previousReport, changedSegmentIds }` (used by W4.11a); no baseline-mode input | `feat(analysis): add tone review engine` |
| **W4.9** Bridge, presentation, presenter | R:B3.10 + R:B3.11 | Add `workspace/presenters/toneItems.ts`: the *why it differs* text from the R:§5.6 templates and the ladder resolutions of §3.9 (rungs 1–3 enabled in W4.11a; rung 4 in W4.11b) | `feat(analysis): bridge and present tone issues as review items` |
| **W4.10** Tone lens | R:B3.12 | Below; adds the **Tone** entry to the side navigation | `feat(ui): add Tone lens to the review workspace` |
| **W4.11a** Fix it yourself, replace, acknowledge, re-check | **new**, below | Rungs 1–3 of the wording ladder; no model call except an explicit re-check | `feat(ui): let authors fix tone issues themselves or supply a replacement, with cheap re-check` |
| **W4.11b** Ask for a suggested rewrite | **new**, below | Rung 4 only; requires W4.11a | `feat(ui): offer a suggested tone rewrite as the last step` |
| **W4.12** Fixtures, benchmark, skill and docs | R:B3.13 + the doc/skill part of R:B3.14 | Tier fixtures; document-first baseline fixtures; `docs/tone-engine.md` | `test(analysis): add tone fixtures and scripted-provider benchmark` |

#### W4.6 — baseline (delta to R:B3.7)
`resolveBaseline({ documentProfile, resolvedPolicy, presetId? })` returns `{ document: BaselineSet, overlay?: BaselineSet }`. `document` is inferred per dimension with R's thresholds (`INFER_MIN_SECTIONS` 3, `INFER_MIN_WORDS` 600, `INFER_DOMINANCE` 0.6); an uninferable dimension is listed `no_dominant_baseline`. `overlay` exists only when the resolved semantic profile is **populated** for that dimension (explicit governance pins always count; defaulted unpinned leaves never do, R:B3.7 test) and drives `comparedWith: "profile"` issues. A preset is used only when the document is too short to infer **and** no overlay exists; it is labelled "starting point, not a standard". Tests: document-only run needs no profile; overlay adds profile departures without removing internal ones; pins win as whole dimensions; thresholds both sides; empty semantic profile yields no overlay.

#### W4.10 — Tone lens (delta to R:B3.12)
The Tone lens is a view in the workspace plus the `tone` route (same components); the route gets its side-navigation entry (**Tone**, after Style) in this batch. Differences from R: **no baseline panel and no mode choice** — the card states "Compared with: the rest of the document" or "your profile"; the Run panel's Tone row supplies consent, Quick/Full and the disclosure; one card expanded at a time (R:§5.6's "12 expanded" is dropped); *Minor differences* and the descriptive section strip stay; session state lives in the workspace store; all ux-state-matrix states are handled (no provider, no consent → inline Allow, empty, running, cancelled, partial, complete with no issues, error, stale). **Tests.** R:B3.12 list adapted; no provider call during preflight; J3 ≤ 4 first, ≤ 2 repeat; revoking `toneReviewConsent` aborts and clears; Tone is part of the `workspace` chunk or its own lazy chunk (initial bundle +≤ 1 KiB).

#### W4.11a — Fix it yourself, write a replacement, acknowledge, re-check (new)
- **Goal.** F1 and F3 for Tone, honouring the owner's condition: rungs 1–3 of the wording ladder (§3.9) with **no model call**, plus a re-check that costs only the changed text.
- **Depends.** W4.9, W4.10, W2.5. **Read first.** `reformat/semanticApply.ts`, `analysis/semantic/preservationValidator.ts` (VERIFY how to compare an original with a replacement and list differences), `word/selectionScope.ts`, `taskpane/findingNavigation.ts`, `analysis/tone/` measurement functions (W4.2/W4.3), `components/semantic/PreservationSummary.tsx`, B0.1's answer to (k).
- **Create.** `workspace/recheck/{changedBlocks,recheckCoordinator,sessionGrant}.ts`; `src/analysis/tone/{recheck,checkReplacement}.ts` (≤ 250 each); `workspace/components/{WhyItDiffers,ReplacementPanel}.tsx` (≤ 250 each); tests.
- **Modify.** `toneItems.ts` (ladder resolutions); the W2.3 card and resolution bar render rung 1 first and reveal the replacement panel on demand.
- **Behaviour.**
  1. **Rung 1.** `WhyItDiffers` is the first thing in an expanded Tone card: both passages side by side, the difference in plain words, why it matters, confidence in words. The only buttons are **I'll fix it myself**, **Write a replacement**, **Acknowledge and skip**; *Not an issue* (and *Update standard* for profile departures) sit in the overflow.
  2. **Rung 2.** *I'll fix it myself* runs Go to and leaves the pane open; an observer edit raises the "may have changed — Re-check" banner.
  3. **Rung 3.** *Write a replacement* selects the passage (so the Apply anchor comes from `readSelectionScope`; if the selection moves, the panel says "Go to the passage again") and opens `ReplacementPanel`, prefilled with the passage. **Check my wording** → `checkReplacement({ original, replacement, issue, baseline })`: re-measures locally for the issue's measured dimensions and reports `closer | about the same | further | not measurable here` in plain words with approximate numbers, and lists changed facts (numbers, dates, names, quantities) as a **warning, not a block**. **Apply my replacement** shows before → after, then writes a tracked change built like `buildSemanticRevisionChange` (precondition = the exact original text; `rationale: "Author's replacement"`); only the revision adapter's own protection or precondition refusals can stop it, and their sentence is shown verbatim. The item moves to `needsRecheck`.
  4. **Acknowledge and skip** (any rung) sets `acknowledged`: resolved for progress, listed under *Skipped*, reversible, with an optional "this is intentional" note kept for *Copy log*.
  5. `recheckTone({ report, changedBlocks, … })`: re-measure changed segments locally; call the model only for changed segments that need a model dimension (`SessionCache` serves the rest; session grant per §3.4 rule 3, text ⊆ disclosed set); recompute only affected section aggregates, departures and ≤ 6 adjudications; merge into the existing report keeping issue IDs and statuses for untouched issues; an issue becomes `fixed` only when it no longer reproduces.
- **Tests** (scripted provider). The first render of a Tone card contains the explanation and **no** suggestion control; the replacement panel has none either in this batch; provider spy shows **zero** calls through rungs 1–3 (re-check excepted, and then only changed text under the grant); local check outcomes and the facts warning; Apply builds exactly one tracked change with the exact precondition; adapter refusal text shown verbatim; `acknowledged` counts as resolved and can be restored; stale selection handled; no `ChangePlan` from the Tone engine (planner guard from R:B3.10 stays); **J5: own fix 0 extra actions, own replacement ≤ 2 (open the panel, Apply)**.
- **Gate.** No model call in rungs 1–3. **Commit.** as table.

#### W4.11b — Ask for a suggested rewrite (rung 4) (new)
- **Goal.** The model suggests wording **only after** the explanation and the author's own options have been offered, and only from inside the replacement panel.
- **Depends.** W4.11a. **Read first.** `analysis/semantic/{semanticReviewEngine,reviewPrompt,contracts}.ts`, `components/semantic/{SemanticRewriteComparison,PreservationSummary}.tsx`, W4.11a's `ReplacementPanel`.
- **Modify.** `analysis/semantic/{contracts,reviewPrompt}.ts` — **additive** optional `alignmentTarget?: { kind: "passage" | "description"; label: string; text: string /* ≤ 600 */ }`; when present the prompt adds it **inside the data delimiters** with "match the tone of this reference; do not change facts, numbers, names or qualifications" (wiring-size edits only; the files are baselined). `ReplacementPanel` — add the secondary button. `toneItems.ts` — add the `suggest` resolution with `parent: "replace"`.
- **Behaviour.** The button label states the send: "Send this paragraph (≈85 words) to <provider> and ask for a suggestion". First time: inline **Allow** for `semanticOptIn` (consent record `via: "run-panel"`). `reviewSemanticSelection` runs with `alignmentTarget` = the compared passage (or the baseline description for profile departures). The returned revision appears **in the replacement box as editable text** with `SemanticRewriteComparison` and `PreservationSummary`; a failed preservation check shows the existing refusal sentence and leaves the author's own text untouched; **Restore my text** returns the author's draft. Apply works exactly as in rung 3, using the author's final text.
- **Tests.** Provider spy: **zero calls** unless the replacement panel was opened **and** Ask was pressed; the Ask control is absent from the card's first screen and from every other resolution bar; prompt carries `alignmentTarget` inside delimiters and an injection string in it is inert; `semanticOptIn` off → inline Allow → consent record visible in Settings → proceeds; preservation failure path; `alignmentTarget` absent ⇒ existing semantic behaviour and tests unchanged; **J5: suggested rewrite ≤ 3 actions (open the panel, Ask, Apply), +1 the first time for Allow**.
- **Gate.** Semantic review request schema stays backward compatible. **Commit.** as table.

### Phase 5 — Substance: reachable conflicts, a way to act, cheap re-check

Common rules: `R:Phase 4 common rules` apply (additive only, no new check ID without a failing fixture, oversized consistency files receive wiring edits only, existing tests and the simulated-model benchmark stay unchanged, nothing is described as independent evidence or verified arithmetic).

| Batch | Spec | Deltas | Commit |
| --- | --- | --- | --- |
| **W5.1** Coverage matrix X1–X8 | R:B4.1 | — | `test(analysis): record expert-report coverage of the consistency engine` |
| **W5.2** Style/Substance routing guards | R:B4.2 | Depends on W3.3 (units) and W3.8 | `feat(analysis): keep style-only variants out of substantive checks` |
| **W5.3** Verification gates | R:B4.3 | **ADR-0164**: below | `feat(analysis): verify evidence and values and grade confirmation before presenting contradictions` |
| **W5.4** Verdict classes and comparison view | R:B4.4 | Adds `confidence` (§3.6 table) beside `verdictClass`; `explanations.ts` carries the confidence sentence | `feat(analysis): classify consistency findings and build comparison views` |
| **W5.5** Substance lens upgrade | R:B4.5 | Below | `feat(ui): present consistency findings as side-by-side decisions with confidence` |
| **W5.6** Value alignment | **new**, below | — | `feat(analysis): propose exact value alignment after the author decides` |
| **W5.7** Local re-check and decision cache | **new**, below | — | `feat(analysis): re-check consistency items locally and reuse unchanged decisions` |
| **W5.8** Claim links (conditional) | R:B4.6 → R:B4.7 → R:B4.8 | Run only if W5.1 marks X2, X5 or X7 `gap` | as R |
| **W5.9** Corpus, traps, accuracy evidence | R:B4.9 | Precision and recall **per confidence tier**; order-sensitivity trap | `test(analysis): add expert-report corpus and trap fixtures for consistency findings` |

#### W5.3 — gates with graded confirmation (delta to R:B4.3)
G1 `evidenceGate`, G2 `valueReparse`, G4, G5 as R. **G3 `confirmationPass`** returns one of `corroborated` (distinct `LlmProvider.name` **and** distinct actual response model, identity from `LlmResponse.model` / `DecisionProviderMetadata`, no invented fields), `self_consistent` (same model; evidence-only prompt built from the two verbatim quotes, their section labels and the existing bounded E-question set, **not** the first pass's reasoning; statement order reversed; temperature 0), `disagreed`, `unavailable`, `capped` (`CONSISTENCY_CONFIRMATION_CAP`, initial 30). Mapping to class and confidence is the §3.6 table. Deterministic conclusive results skip G3. Coverage counters: `confirmationCorroborated`, `confirmationSelfConsistent`, `confirmationDisagreed`, `confirmationUnavailable`, `confirmationCapped`. **Tests:** each status maps to the right class and label; same-model never produces the words "confirmed by a second model" or "independent" (banned-term test); an order-sensitive model (contradiction in one order only) is demoted; distinct-model path; cap; deterministic proof skips the pass; model calls bounded by the adjudication budget plus the cap; all existing consistency tests unchanged except any case that previously presented an unverified issue (listed in the commit body).

#### W5.5 — Substance lens upgrade (delta to R:B4.5)
Builds on W2.7a. List grouped *Conflicts: decide which is correct* · *Differs from the rest of the document* · *Possible conflicts* (collapsed) with a link to *Checked and explained*; each card shows the class banner, **confidence in words** ("found by direct comparison", "confirmed by a second model", "checked twice by the same model"), positions side by side with cited basis and *Go to*, "Also stated in N other places", *What was checked*; withheld items counted in plain words ("4 possible conflicts could not be verified and are not shown"). R's session-only decision panel is replaced by the shell decisions from W2.7a; "Corrections to make" are tray items. An existing `suggestedText` appears as "Possible wording" **inside the *Write a replacement* panel** (rung 3, prefilled for the author to edit); **Ask for a suggested rewrite** (rung 4, the chosen statement as protected fact) exists only inside that panel and reuses `ReplacementPanel` from W4.11a/b (§3.9). **Tests:** every class and confidence renders; decision flow; copy summary; keyboard; guards; bundle +≤ 1 KiB.

#### W5.6 — Value alignment proposals (new)
- **Goal.** F2: after the author decides which statement is right, make the other match with one reviewed step.
- **Depends.** W5.4, W5.5; B0.1 answer (m). **Read first.** `analysis/consistency/normalisation/*`, `comparison/deterministicEvaluationResolver.ts` (value comparison), `analysis/anchorResolution.ts`, `reformat/orchestrator.ts` (`applyReviewedPlan`), `reformat/semanticApply.ts` (`buildSemanticRevisionChange` — the "no `Finding`" precedent), `changes/planner.ts`.
- **Create.** `src/analysis/consistency/alignment/{valueAlignment,renderValue,locateValueSpan}.ts` (≤ 250 each); `workspace/components/AlignmentPreview.tsx`; tests.
- **Behaviour.** `proposeAlignment({ chosen, other, document })` → `{ ok: true, change } | { ok: false, reason }`.
  *Preconditions (all required):* both claims carry typed values of the same kind (quantity with compatible unit, date, percentage, currency, count); G1 and G2 passed; the same subject, period, scenario and basis (the verdict says so); the other statement's **value text** is located exactly once inside its verbatim quote and the document range slice equals that text (validated against `fullText`); the node is writable by the revision adapter (table cells and protected nodes yield the disabled reason "This value is in a table. Edit it in Word.").
  *Rendering:* `renderValue` keeps the other statement's surface conventions where unambiguous (thousands separator, unit symbol vs name, date style) and otherwise uses the chosen statement's text; it never changes the number of decimal places beyond the chosen value's.
  *Output:* a `Change` built the way `buildSemanticRevisionChange` builds one — range, unit and **precondition = exact original text** from the validated anchor, approval state from the user's Apply — passed to `applyReviewedPlan`. No new `FindingKind`, no new write path. The preview reads "12 weeks → 14 weeks (section 5.2)" and states "Figures that depend on this value, such as totals, are not recalculated."
  *Outliers:* for *Differs from the rest*, **Change 1 statement to match 6 others** aligns to the majority value; for clusters with several minority statements each gets its own preview (cap 20).
- **Tests.** Each value kind; surface conventions preserved; unlocatable span, table cell and different-scope pair are disabled with reasons; the change replaces only the value substring and the re-parsed result equals the chosen value; cap; 100 proposals ≤ 100 ms; zero provider calls; the planner and `FindingKind` set are unchanged.
- **Gate.** The author must press Apply; the preview is always shown. **Commit.** as table.

#### W5.7 — Local re-check and decision cache (new)
- **Goal.** F3 for Substance: fixing a conflict is verified without re-paying for the whole report.
- **Depends.** W5.6, W2.6, W2.5. **Read first.** `indexedEngine.ts` (candidate and adjudication loop, via `sed -n`), `anchorResolution.ts`, `workspace/recheck/*` (W4.11a).
- **Create.** `src/analysis/consistency/recheck/{localRecheck,decisionCache}.ts` (≤ 250 each); tests.
- **Behaviour.** `recheckLocal(item, snapshotNow)`: re-resolve both evidence ranges (text equality of the recorded excerpt, else `anchorResolution`), re-parse both values, recompute the G2 comparison → `resolved` | `still_conflicting` | `evidence_changed` (the statement was edited or removed → `needsRecheck`, offer *Re-check with AI*). Non-value conflicts go straight to `needsRecheck`. **AI re-check** re-extracts only changed batches (W2.6 cache) and reuses a `DecisionCache` (`SessionCache` keyed by hash of the evidence pair + question set + prompt version + provider + model) so unchanged candidate pairs make **no** provider call; only new or changed pairs are adjudicated, still subject to the confirmation cap. Session grant rules per §3.4.
- **Tests.** Fixed by edit ⇒ `fixed`; unchanged conflict stays `open`; deleted statement ⇒ `needsRecheck`; after a one-paragraph edit the provider spy sees extraction for that batch and adjudication for new pairs only; cache cleared on revoke/document switch; J6 complete (decide → Make this match → Apply → fixed, ≤ 3 actions).
- **Commit.** as table.

### Phase 6 — Combined review as the workspace the user lives in

| Batch | Spec | Deltas | Commit |
| --- | --- | --- | --- |
| **W6.1** Coordinator | R:B5.1 | Depends on W4.8, W5.4, W2.7b (not on W5.8/W5.9); one run confirmation carries `engines: [...]` so one **Send** covers the selected AI engines; Style needs no provider; failures isolated per engine | `feat(analysis): add combined review coordinator` |
| **W6.2** Related links as chips | R:B5.2 | Output feeds `RelatedChips` on cards ("Also flagged by Substance ▸"); adds Tone T5/T6/T16 ↔ Substance X6 summary-versus-detail; links never merge or suppress | `feat(analysis): link related findings across engines` |
| **W6.3** Workspace completion | R:B5.3 | Below | `feat(ui): complete the review workspace with all three lenses` |
| **W6.4** Orchestration and journey tests | R:B5.4 | Plus `tests/journeys/J1…J7.test.tsx` against §2.1 | `test(analysis): cover combined orchestration and user journeys` |

#### W6.3 — Workspace completion (delta to R:B5.3)
All three engines are rows in the one Run panel; one **Send** covers the selected engines (each still needs its own persisted flag, granted inline). The tray shows progress ("23 open · 8 resolved") and *Copy log*; per-lens coverage notices state what was and was not examined; a failed engine shows *Try again* and never removes another engine's items; *Stop AI re-checks* ends the session grant. R's separate *Related* tab is dropped in favour of chips. Ribbon and deep links open the matching lens inside the workspace. There is **no** overall score, aggregate confidence or pass/fail (D27). **Tests:** states (nothing runnable, partial availability, running, partial failure, complete, stale, cancelled); the consent matrix across all three engines; guards; initial bundle +≤ 1 KiB; workspace chunk lazy.

### Phase 7 — Calibration, performance, privacy, release

| Batch | Spec | Deltas | Commit |
| --- | --- | --- | --- |
| **W7.1** Calibration harness | R:B6.1 | Conflict precision reported **per confidence tier**; Tone issue precision per `surface` tier (evidence needed before a tier is promoted); false-positive rate on benign and intentionally varied text | `test(analysis): add calibration protocol and metrics harness` |
| **W7.2** Performance validation | R:B6.2 | Adds §5.3 UX budgets; compares the preflight time estimate with scripted-latency measurements; records Word-host timing protocol as pending human evidence | `docs(docs): record performance validation for the three engines` |
| **W7.3** Privacy and consent verification | R:B6.4 | Consent matrix (§5.4 item 3); session-grant scope (only already-disclosed text; ends on revoke/provider change/close); caches never persisted or logged; Run panel disclosure strings asserted; `docs/privacy-security.md` data-flow table covers all three engines and re-checks | `test(analysis): verify consent gates, grants and caches` |
| **W7.4** User guide, in-product help, release | R:B6.5 | **Create `docs/user-guide.md`** (the workflow: Review document → Allow and Send → fix, keep or dismiss → Re-check; limits: advisory, sampling, consent, no external fact checking, no automatic rewriting); dismissible first-run tips on Home; `docs/onboarding.md` stays developer-only; ux-state-matrix, accessibility, ui-copy-audit; ROADMAP/README/CHANGELOG with honest status; final report per phase and the list of items still needing a human | `docs(docs): add user guide and update roadmap, state and changelog` |

---

## 7. Appendices

### 7.1 Dependency graph

```text
W0.1 ─┬─ W0.2
      ├─ W0.3
      └─ W1.1 ─┬─ W1.2 ─────────────────────────────────────────── W3.1 (also needs W0.3)
               ├─ W1.3 ─ W1.5 ─ W1.6 ─ W2.5 ─ W2.6 ─┐
               └─ W1.4 ─ W2.1 ─ W2.2 ───────────────┤
                         W1.5 ─ W2.3 ─ W2.4 ─────────┼─ W2.7a ─ W2.7b   [Phase 2 release]
W3.1 ─ W3.2 ─ W3.3 ─ W3.4 ─ W3.5 (needs W2.7b) ─ W3.6 ─ W3.7 ─ W3.8 ─ W3.9 ─ W3.10 ─ W3.11 ─ W3.12
W2.5 ─ W4.1 ─ W4.2 ─ W4.3 ─ W4.4 ─ W4.5 ─ W4.6 ─ W4.7 ─ W4.8 ─ W4.9 ─ W4.10 ─ W4.11a ─ W4.11b ─ W4.12
W2.7b + W0.1 ─ W5.1 ─ W5.2 (needs W3.3) ─ W5.3 ─ W5.4 ─ W5.5 ─ W5.6 ─ W5.7 ─ [W5.8] ─ W5.9
W4.8 + W5.4 + W2.7b ─ W6.1 ─ W6.2 ─ W6.3 ─ W6.4 ─ W7.1 ─ W7.2 ─ W7.3 ─ W7.4
```

Phases 3, 4 and 5 are independent after Phase 2 and may be interleaved; the recommended order is 2 → 3 → 4 → 5 → 6 → 7. **Each phase leaves the repository releasable**: no failing test, dangling import, unreachable setting or route without a page.

### 7.2 Traceability: R batches → v2 batches

| R | v2 | R | v2 | R | v2 |
| --- | --- | --- | --- | --- | --- |
| B0.1 | W0.1 | B2.1 | W3.1 | B3.9 | W4.8 |
| B0.2 | W0.2 | B2.2 | W3.8 | B3.10, B3.11 | W4.9 |
| B0.3 | W0.3 | B2.3 | W3.2 | B3.12 | W4.10 |
| B1.1 | W1.1 | B2.4, B2.5 | W3.6 | B3.13 | W4.12 |
| B1.2 | W1.2 | B2.6 | W3.4 | B3.14 | W4.11a/b (fix path) + W4.12 (docs) |
| B1.3 | W1.3 | B2.7, B2.8 | W3.3 | B4.1–B4.9 | W5.1–W5.9 |
| B1.4 | W1.4 | B2.9 | W3.9 | B5.1–B5.4 | W6.1–W6.4 |
| B1.5 | W1.5 | B2.10, B2.11 | W3.10 | B6.1 | W7.1 |
| B3.1 | W2.5 | B2.12, B2.13 | W3.5 | B6.2 | W7.2 |
| B3.2–B3.5 | W4.1–W4.4 | B2.14 | W3.7 + W3.12 | B6.3 | W2.6 |
| B3.6 | W4.5 + W1.6 | B3.7 | W4.6 | B6.4, B6.5 | W7.3, W7.4 |
| B3.8 | W4.7 | | | | |

New in v2: W1.6 (partly), W2.1–W2.4, W2.7, W3.11, S1b/S4b, W4.11a/b, W5.6, W5.7, journey tests.

### 7.3 Definition of done

1. Every batch gate met; `npm run verify` green on the final commit; `npm run size:check` green with no unrecorded baseline growth.
2. **Journey tests J1–J7 pass at the §2.1 targets** on the final commit, and no journey regressed relative to the previous phase.
3. **No dead ends:** the no-dead-ends test passes for every presenter and issue class; every issue offers a resolution (or a reason), *Acknowledge and skip* or *Not an issue* where intent is plausible, and a re-check.
4. **One consent moment:** the consent matrix test shows zero provider calls unless the persisted flag **and** the Send action are present; no UI string uses "unredacted"; revoking consent aborts work and clears caches and grants; every grant, including an inline one, is visible in Settings with its date and where it was given.
5. **Style:** every family shows the document's dominant form, share and profile expectation; exact, safe groups fix in one step; ambiguous groups require a choice; with no profile, the document-only checks still produce findings.
6. **Tone:** issues are plain-language items with side-by-side passages; only `issue`-tier dimensions raise issues by default; the document is the baseline; every issue opens with *why it differs*, then can be fixed by the author, replaced with the author's own text, acknowledged and skipped, or dismissed; a model suggestion is requested only from the replacement panel; re-check sends only changed text.
7. **Substance:** conflicts are reachable with honest confidence labels; nothing is called independent unless a distinct model said so; an author's decision can end in a previewed value alignment; value conflicts re-check locally.
8. R's DoD items 2, 3, 4, 5, 6, 8, 10, 11 and 12 stand (size guard, performance budgets, privacy gates, coverage matrix with true statuses, no new `FindingKind`, one `StyleProfile`/`GovernanceProfile`/`ResolvedPolicy` per run, no composite score, author control, open evidence gates reported). Item 11 carries one amendment (ADR-0163): after the author has decided which statement is correct, Substance may propose an exact, previewed value alignment; unresolved conflicts still remain decisions.
9. Documentation: ADR-0159…0167 recorded with final status; `docs/user-guide.md` exists; `docs/onboarding.md` is unchanged in purpose.
10. **Still open and reported as such:** Word-host matrix, live-model benchmark and calibration, owner-annotated corpus, real-document timing. This plan never marks them passed.

### 7.4 Risk register (changes and additions to R:§7.3)

| Risk | Mitigation |
| --- | --- |
| Inline consent weakens the privacy model | Both engine gates unchanged; only the Send action mints the run confirmation; disclosure states destination, model, size and "exact text is sent"; every grant and revoke is recorded and visible in Settings; consent matrix test; ADR-0162 approved |
| Same-model self-consistency overstates certainty | Moderate label in words; never "independent"; conflict precision reported per tier; tier can be disabled by one constant if calibration shows over-eager behaviour |
| Tone rewrite changes meaning | The ladder: explanation first and the author's own fix or replacement before any model call; existing protected-fact and preservation validation; preview; tracked change; the model is called only from the replacement panel, per passage; the engine never writes |
| Value alignment edits the wrong span | Exact-once location validated against `fullText`; precondition = exact original text; disabled when ambiguous; always previewed; dependants warning |
| Re-check reads stale caches | Keys include text hash and all versions; cleared on revoke, document switch, disposal; re-check marks `fixed` only when the issue no longer reproduces |
| Workspace becomes a second monolith | Presenters/recheck/components are separate modules with caps and lint scopes; `PaneRouter.tsx` gets one ≤ 15-line provider mount |
| Phase 2 touches working Consistency Review | Engine request and results unchanged; only the page's consent/run flow and result presentation change; existing consistency tests stay green |
| Zero-setup Style produces noise | Document-only policy runs profile-free rules only; coverage states what was skipped; banner invites a profile |
| Tier choices hide real tone problems | `minor` and `descriptive` are visible (Minor differences, section strip); promotion to `issue` is evidence-driven (W7.1) |
| Plan too long for cheaper agent models | Batches ≤ ~120 lines; R is read by section only; agent protocol limits reads per batch |

### 7.5 Command reference

```text
npm run typecheck  (npx tsc --noEmit)        typecheck
npx eslint <paths> --max-warnings 0          lint changed paths
npx vitest run <paths>                       run selected tests
npm run size:check                           file-size guard — created in W0.2
npm run docs:validate                        documentation links
npm run skills:validate                      skill validation
npm run test:coverage                        coverage gate
npm run build:check                          build and artifact budgets
npm run verify                               full verification graph (end of each phase)
TF_CALIBRATE=1 npx vitest run tests/unit/analysis/calibration    calibration results — created in W7.1
TF_PERF=skip                                 local-only opt-out of perf guards — created in W0.3 (CI never sets it)
Node >= 26 and npm >= 12 are required; on older toolchains record "not run (toolchain)".
```
