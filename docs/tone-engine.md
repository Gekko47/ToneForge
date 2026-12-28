# Tone engine

Tone finds passages whose tone differs from the rest of the document, or from the author's tone profile, and
explains why. It never rewrites anything on its own.

## On this computer (ADR-0188)

`src/analysis/tone/local/` runs after the Style scan with no provider, permission or prompt. It reads only the author's
own words and asks about loaded words, opinion and fact, each section's purpose, how the parties are treated, legal
conclusions, certainty, sudden changes between neighbours, and measured shifts in formality and word choice. A steady drift from
start to end is reported once (`drift.ts`). **What each section is for** shows each section's purpose, and a correction there
changes what the section is compared with until ToneForge closes (ADR-0208). Its limits are in the
[test record](test-record.md). When the AI review has run, that review's comparison replaces the local measured shifts.

## Pipeline

structure → section purpose → segments → local measurement and model profiling → document-first baseline
(with an optional profile overlay) → departures → second reading → adjudication → report.

A difference that rests on one AI reading of one passage is read again, without the first answer. If it is not found
twice it is dropped and counted (ADR-0198).

A value measured locally is never replaced by the model's answer. Where they disagree the measurement stands, its
confidence drops one step, and What was checked shows how many passages were affected.

When the second model is a decision model, it does the reading (`model/decisionReading.ts`). It answers set questions about
each passage and each paragraph, and a difference is checked by asking the opposite question instead of a second reading.
`engine/markedParagraphs.ts` reports a paragraph that claims complete certainty, chats, sounds heated or criticises a
person, when the rest of the report does not (ADR-0199). `engine/statementChecks.ts` asks about single sentences: whether a
bare statement is really the author's judgement, and whether one point is held with two degrees of certainty (ADR-0202).

## What is sent

By the AI review: eligible body text, in batches, to the model named beside Send, only after both consent gates. Quoted ranges are
marked as quotations. A passage read again is sent again. Headers, footers, notes and comments are not read.

## Acting on a difference

1. Read why it differs.
2. Fix it yourself, acknowledge it, or mark it as not an issue.
3. Write a replacement: facts are checked locally and the edit is a tracked change.
4. Ask for a suggested rewrite from inside the replacement box.

## Limits

Thresholds are uncalibrated. The benchmark in [tone-benchmark.md](tone-benchmark.md) checks the comparison
rules on synthetic inputs only. The pane reads no paragraph styles, so every heading counts as level 1.
