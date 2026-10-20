# Home two-state uniformity — audit and fixes

Scope: the Home page in its two real states — **empty** (no deterministic
profile, no semantic profile, no provider) and **fully configured** — and the
three `ReviewModeCard`s it renders. Behaviour and routing are preserved except
where the brief itself asks for the change (the empty-state Deterministic card
and the redundant Ready pill).

## Audit findings — four real defects

1. **The empty-state Deterministic card is a dead end while the Semantic card
   offers a way forward.** `deterministicCard` with `profile === null` returns
   `Run review` **disabled**, with no destination and no metadata.
   `semanticCard` in the same situation returns `Choose style`, **enabled**,
   destination `semantic-style`, metadata "No active Semantic Style". The same
   condition produces the opposite affordance on the two cards that sit
   side by side.
2. **The status pill cannot shrink.** `ToneBadge` sits in `CardHeader`'s
   `action` slot with no `minWidth: 0`, no `maxWidth: 100%` and no truncation,
   so a long status beside a long title pushes the header row past the pane
   edge — the spill defect the brief names. The badge also carries no `title`,
   so a truncated value would be unrecoverable.
3. **Card rhythm is not uniform.** `profileLabel` and `metadata` render only
   when present, so the empty-state Deterministic card has zero metadata lines
   while the Semantic card has one. Footers sit at different offsets and the
   cards end up different heights.
4. **The configured state has two status signals.** The `Ready` `StatePill`
   rendered above the cards (added in the earlier pass) duplicates the header
   marker strip that `buildPaneHeader` → `PaneHeader` already carries — the
   canonical status area. One signal, one place.

Supporting defect: `Home.tsx` hardcodes the Deterministic card's destination to
`"review"` and ignores `primaryAction.destination` for the Deterministic and
Consistency cards; only the Semantic card reads it. Fix 1 requires all three to
read it.

## Fixes

### F1 — Empty-state parity (`homeState.ts`)

`deterministicCard` with `profile === null` becomes the same shape as the
Semantic card's empty state:

- `statusText: "Unavailable"`, `status: "neutral"`
- `metadata: "No active Deterministic Style"`
- `primaryAction: { label: "Choose style", disabled: false, destination:
"profile" }` — the identical label, placement, control and enabled state as
  the Semantic card's, routing to the Deterministic Style page where the
  saved-profiles selector lives.

### F2 — One destination rule (`Home.tsx`)

All three cards render their primary button through one local renderer that
reads `primaryAction.destination ?? DEFAULT`, with defaults `review` /
`semantic-review` / `consistency`. Every existing state keeps its route; the
empty Deterministic state gains the `profile` route.

### F3 — A pill that cannot overflow (`ReviewModeCard.tsx`)

- The header's action slot gets a wrapper with `minWidth: 0`, `maxWidth: 100%`,
  `overflow: hidden`, and the badge gets `whiteSpace: nowrap`,
  `textOverflow: ellipsis`, `overflow: hidden`, `maxWidth: 100%` — it truncates
  instead of pushing.
- `title={statusText}` on the badge, so the full value survives truncation on
  hover. Truncation never removes the information; it moves it to the tooltip.

### F4 — Uniform card rhythm (`ReviewModeCard.tsx`)

- The metadata block renders as exactly two lines, always: `profileLabel` and
  `metadata`, each showing a non-breaking space when absent. Every card then
  has the same line count, the same height and a footer at the same offset —
  with no pixel minimums for the sizing guard to refuse.
- Both lines carry `title` when they carry text.

### F5 — One status signal (`Home.tsx`)

Delete the `state.setup.complete` `Ready` pill block and its now-unused
imports. The header marker strip is the canonical status area; each card
already carries its own mode status.

### F6 — Polish, verified rather than restyled

- Corner radius, borders, hover, focus and disabled states come from Fluent's
  `Card` / `Button` / `Badge` defaults; nothing overrides them, so they are
  already uniform — the fix is not to touch them.
- Badge tones come from the one `STATUS_TONE_COLOR` map; contrast is untouched.
- No new fixed widths or pixel floors; `controlSizing.test.ts` already fails on
  any new one.

## Tests

- `homeState.test.ts`: "disables Run review when no deterministic profile
  exists" becomes "offers Choose style when no deterministic profile exists" —
  enabled, destination `profile`, `Unavailable`, the metadata line.
- `Home.test.tsx`:
  - empty state: the Deterministic card shows `Choose style` and routes to
    `profile`; the Semantic card shows `Choose style` and routes to
    `semantic-style` — the same label and the same enabled state on both.
  - configured state: no `Ready` text anywhere and no setup card; the
    Deterministic card routes to `review`.
  - uniform structure: all three cards expose the same slot order and the same
    two-line metadata rhythm.
- The Phase 4 ready-pill tests are rewritten for the pill's removal.

## Docs

`ux-state-matrix.md` (Home rows for both states), `ui-copy-audit.md` (Home
row), `manual-verification.md` (a visual pass for both states at 320 and
480 px: pill truncation on hover, equal card heights, no horizontal scroll),
`CHANGELOG.md` (one bullet).

## Not doing

- No new components. `StatePill` stays for other surfaces; Home stops using it.
- No change to the Consistency card's empty state — it is enabled and routes
  correctly, and the brief names the Deterministic and Semantic cards.
- No pixel minimums — the sizing guard would fail them, and rhythm comes from
  line count, not magic numbers.
