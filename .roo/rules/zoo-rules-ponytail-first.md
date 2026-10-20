---
name: toneforge-ponytail-first
description: Apply Ponytail lazy senior dev principles before any coding — YAGNI, reuse existing code, minimal diff.
---

# Ponytail First

Before writing any code, run the Ponytail decision ladder. The best code is the code never written.

## When to use

- Any coding task in this repo.
- Before consulting any other `toneforge-` skill.
- Before creating new files, adding dependencies, or writing boilerplate.

## Decision ladder

The authoritative ladder is the [`ponytail`](../skills/ponytail/SKILL.md) skill:
YAGNI, reuse what exists, standard library, native platform feature, an
already-installed dependency, one line, then the minimum code. This rule exists
so the ladder applies in every mode; the skill carries the method and the failure
modes. Do not restate the ladder here — two copies drift, and the stale copy is
the one an agent reads first.

## Rules

- No abstractions that weren't explicitly requested.
- No new dependency if it can be avoided.
- No boilerplate nobody asked for.
- Deletion over addition. Boring over clever. Fewest files possible.
- Shortest working diff wins, but only once you understand the problem.
- Question complex requests: "Do you actually need X, or does Y cover it?"
- Pick the edge-case-correct option when two stdlib approaches are the same size.
- Mark deliberate simplifications that cut a real corner with a `ponytail:` comment naming the ceiling and upgrade path.

## Not lazy about

- Understanding the problem (read it fully and trace the real flow before picking a rung).
- Input validation at trust boundaries.
- Error handling that prevents data loss.
- Security.
- Accessibility.
- The calibration real hardware needs.
- Anything explicitly requested.

Lazy code without its check is unfinished: non-trivial logic leaves ONE runnable check behind (an assert-based demo/self-check or one small test file; no frameworks, no fixtures). Trivial one-liners need no test.

## Referenced resources

- `.roo/skills/ponytail/SKILL.md` — the Ponytail skill
- `docs/architecture.md` — module boundaries
- `ROADMAP.md` — stage sequencing
