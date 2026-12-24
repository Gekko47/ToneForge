# Calibration protocol

How to measure how often the Style, Tone and Substance findings are right. Until an owner supplies annotated
documents, the only file is a synthetic one, and its figures are not accuracy evidence. Constants marked
`UNCALIBRATED` in the source stay marked until a results file supports a change.

## Choose documents

Use real documents you are allowed to analyse, across the contexts you care about (expert report, technical
report, legal submission). Include some with nothing to find, and some that vary on purpose (quotations, another
party's position, a deliberately firmer conclusion). One example does not validate a whole profession.

## Annotate

Each document is one JSON file in `tests/fixtures/annotated/`, in the shape of
`tests/helpers/annotationSchema.ts`. **Put no document text in it.** Name passages with location ids of your own,
such as paragraph numbers, and identify the document by a hash of its text.

1. Annotate before looking at the engine output.
2. Under `expected`, list every finding you consider correct: engine, category, severity, location.
3. Under `intentionalVariation`, list passages that differ on purpose.
4. Set `benign` when there is nothing to find.

## Record the run

Run the add-in over the document with a real provider, then copy each finding into `run.findings` with the same
location ids, together with the provider, model and date. Add `tier` (the Substance confidence tier or the Tone
surface tier) and set `presentedAsConflict` for findings shown as a conflict.

## Measure

```powershell
$env:TF_CALIBRATE = "1"; npx vitest run tests/unit/analysis/calibration; Remove-Item Env:TF_CALIBRATE
```

This writes `docs/calibration-results.md`. The headline is conflict precision, the share of findings presented as
a conflict that annotators agree are true contradictions, shown beside recall. A finding matches an annotation
when engine, category and location agree; a repeat of the same finding counts as a false alarm.

## Before changing a threshold

A tier is promoted or a constant changed only with a results file from annotated real documents, and the change
names that file.
