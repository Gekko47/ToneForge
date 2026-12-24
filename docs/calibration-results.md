# Calibration results

**1 of 1 documents are synthetic.** Their figures test the harness and are not accuracy evidence.

Documents: 1. Runs: scripted · none · 2026-12-24.

- **Conflict precision: 100% (1/1)**, recall 50% (1/2)
- Benign documents with any finding: n/a (0)
- Intentionally varied passages flagged: 100% (1/1)
- Severity agreement on true positives: 67% (2/3)

## Precision by tier

| Tier               | Precision  |
| ------------------ | ---------- |
| substance direct   | 100% (1/1) |
| substance possible | 0% (0/1)   |
| tone minor         | 0% (0/1)   |
| tone primary       | 100% (1/1) |

## By engine

| engine    | TP  | FP  | FN  | Precision  | Recall     |
| --------- | --- | --- | --- | ---------- | ---------- |
| style     | 1   | 0   | 0   | 100% (1/1) | 100% (1/1) |
| substance | 1   | 1   | 1   | 50% (1/2)  | 50% (1/2)  |
| tone      | 1   | 1   | 0   | 50% (1/2)  | 100% (1/1) |

## By category

| category                        | TP  | FP  | FN  | Precision  | Recall     |
| ------------------------------- | --- | --- | --- | ---------- | ---------- |
| style language.variant.spelling | 1   | 0   | 0   | 100% (1/1) | 100% (1/1) |
| substance C1                    | 0   | 0   | 1   | n/a (0)    | 0% (0/1)   |
| substance C2                    | 0   | 1   | 0   | 0% (0/1)   | n/a (0)    |
| substance C6                    | 1   | 0   | 0   | 100% (1/1) | 100% (1/1) |
| tone T5                         | 1   | 1   | 0   | 50% (1/2)  | 100% (1/1) |

## By severity

| severity         | TP  | FP  | FN  | Precision  | Recall     |
| ---------------- | --- | --- | --- | ---------- | ---------- |
| style low        | 1   | 0   | 0   | 100% (1/1) | 100% (1/1) |
| substance high   | 1   | 0   | 0   | 100% (1/1) | 100% (1/1) |
| substance medium | 0   | 1   | 1   | 0% (0/1)   | 0% (0/1)   |
| tone low         | 1   | 1   | 0   | 50% (1/2)  | 100% (1/1) |

## By context

| context       | TP  | FP  | FN  | Precision | Recall    |
| ------------- | --- | --- | --- | --------- | --------- |
| expert report | 3   | 2   | 1   | 60% (3/5) | 75% (3/4) |
