# ToneForge Owner Decisions

This file records one line per owner decision. An agent never infers a
decision; only the product owner approves, declines, or leaves one pending.
Recorded 2026-12-19 from
[`toneforge-three-engine-implementation-plan-v2.md`](toneforge-three-engine-implementation-plan-v2.md)
§4.3.

- **D2** — Revise ADR-0154: closed spelling and hyphenation variant lexicon, `enforceLocale` default `false` — **Approved** (2026-12-19; no amendment; W3.8 and the ADR-0154 revision are unconditional).
- **D32** — ADR-0162 affirmative Send action and inline consent — **Approved** (2026-12-19; amendment: inline consent must be noted visibly through the consent record shown in Settings, §3.4 rule 5, W1.4).
- **D33** — ADR-0163 Tone rewrite through the existing pipeline — **Approved with conditions** (2026-12-19; amendment: the wording ladder §3.9 — why it differs first; the author can fix it themselves, acknowledge and skip, or write their own replacement; only then is a model suggestion requested; W4.11 is split into W4.11a (rungs 1–3, no model) and W4.11b (rung 4)).
- **D34** — ADR-0164 confidence tiers — **Approved** (2026-12-19; no amendment).
- **D36** — ADR-0166 document-first baseline and tiers — **Approved** (2026-12-19; no amendment).
- **D40** — Navigation relabels — **Approved with an amendment** (2026-12-19; amendment: Style, Tone and Substance stay in the side navigation pane, §3.8). The amendment was replaced on 2026-12-26 by CO-1.

Recorded 2026-12-25 from
[`toneforge-findings-ux-spec.md`](toneforge-findings-ux-spec.md) §11. UX-7
is pending.

- **UX-1** — The _All_ tab may group findings from the three engines by priority — **Approved** (2026-12-25; every row names its lens, no cross-engine score; amends ADR-0161 and ADR-0162).
- **UX-2** — One-tap fix from a list row for exact, safe changes — **Built** (2026-12-25; owner verdict, see ADR-0170).
- **UX-3** — Advance after every successful decision, document changes included — **Built** (2026-12-25; owner verdict).
- **UX-4** — Fold _Neither: investigate_ into _Acknowledge and skip_ with an optional note — **Approved** (2026-12-25; these items count as resolved).
- **UX-5** — Before any AI consent, _Review document_ shows the AI run as one line — **Built** (2026-12-25; owner verdict).
- **UX-6** — _I'll fix it myself_ reads _Fix it myself_ — **Built** (2026-12-25; owner verdict; amends the ADR-0164 wording).
- **UX-8** — _Back to Home_ is a header icon button on these pages — **Built** (2026-12-25; owner verdict).

UX-7 (make _Not an issue_ survive closing the pane) is not built and remains pending.

Recorded 2026-12-26 from
[`completion-outcomes.md`](../docs/completion-outcomes.md). None of these is built yet.

- **CO-1** — Style, Tone and Substance leave the side menu and stay as tabs on the review page — **Approved** (2026-12-26; replaces the D40 amendment).
- **CO-2** — Style and Tone profiles become one profile — **Approved** (2026-12-26).
- **CO-3** — Full review replaces Home — **Approved** (2026-12-26).
- **CO-4** — Governance becomes the Protection tab of the profile — **Approved** (2026-12-26).
- **CO-5** — Contrasting colour and bold mark key items only; general text is plain and high-contrast in both themes, on every button, panel and pane — **Approved** (2026-12-26).
- **CO-6** — Footnotes are checked against the text only when the user turns it on. This overrides footnote protection for reading; notes are never changed — **Approved** (2026-12-26).
- **CO-7** — Word's automatic numbering is checked for skipped or broken numbers — **Approved** (2026-12-26).
- **CO-8** — Checks ST-15 to ST-22, TN-11 to TN-16 and SB-13 to SB-22 are required for completion — **Approved** (2026-12-26).
