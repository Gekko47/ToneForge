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

## Measure a live model

`npm run measure:live` runs the real Tone and Substance engines on marked-up documents with a model you choose, and
scores correct, found and repeatable for each engine and report type. It sends the full text of those documents to
OpenRouter and costs money. It shows what it will send and about how many requests, then waits for you to type `send`.

Keep the documents in a folder **outside the repository**. Each one is a text file, with `#` headings and a blank line
between paragraphs, and a JSON file beside it:

```json
{
  "text": "report-1.md",
  "context": "delay",
  "synthetic": false,
  "benign": false,
  "annotators": ["first reader", "second reader"],
  "date": "2027-01-15",
  "approval": { "by": "owner", "date": "2027-01-15", "providers": ["openrouter"] },
  "expected": [
    { "engine": "substance", "severity": "high", "passages": ["was 42 days", "was 57 days"] },
    {
      "engine": "tone",
      "category": "T5",
      "severity": "medium",
      "passages": ["unquestionably caused"]
    }
  ],
  "intentionalVariation": []
}
```

A document whose `approval` does not name the provider is never sent. Each passage must be found in one paragraph only.
A Substance finding is right when it is in the same paragraphs as a marked conflict, whichever check found it. A Tone
finding must also name the same quality, and a finding about questions, reasons or assumptions the same check, such as
`"category": "noBasis"`. The checks are named in [`argument.ts`](../src/analysis/consistency/contracts/argument.ts).

[`tests/fixtures/live/argument`](../tests/fixtures/live/argument) holds fifteen invented reports marked up for those checks, one
report type for each. They measure how well a model answers, and count as no evidence about real reports.

```powershell
node --env-file=.env scripts/measure-live.mjs --set C:\path\to\documents --model <model id>
```

The key is read from `OPENROUTER_API_KEY`. `--second-model` adds a second model, without which no conflict that a model
judged can be confirmed. `--engine`, `--runs` (3), `--max-requests` and `--out` are optional.

Scores are saved in a `results` folder beside the documents. They hold no document text, file name or person's name,
and they record the prompt versions: a result is out of date once any of those changes. A target is judged only on 100
or more findings from real documents, and never after a failed run. The text file loses Word's tables, notes and
formatting, so this measures prompts and not Word. Style uses no model, and Selection and profile learning are not
measured.

## Before changing a threshold

A tier is promoted or a constant changed only with a results file from annotated real documents, and the change
names that file.
