# Tone engine

Tone finds passages whose tone differs from the rest of the document, or from the author's tone profile, and
explains why. It never rewrites anything on its own.

## Pipeline

structure → section purpose → segments → local measurement and model profiling → document-first baseline
(with an optional profile overlay) → departures → adjudication → report.

## What is sent

Eligible body text, in batches, to the configured provider, only after both consent gates. Quoted ranges are
marked as quotations. Headers, footers, notes and comments are not read.

## Acting on a difference

1. Read why it differs.
2. Fix it yourself, acknowledge it, or mark it as not an issue.
3. Write a replacement: facts are checked locally and the edit is a tracked change.
4. Ask for a suggested rewrite from inside the replacement box.

## Limits

Thresholds are uncalibrated. The benchmark in [tone-benchmark.md](tone-benchmark.md) checks the comparison
rules on synthetic inputs only. The pane reads no paragraph styles, so every heading counts as level 1.
