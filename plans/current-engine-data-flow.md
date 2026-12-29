# Current engine data flow

Traced from the code on 29 December 2026, branch `fix/test-pack-2-coverage`. Red marks a step
that exists but receives almost nothing. Dashed boxes are not in either plan.

```mermaid
flowchart TD
  W[Word document] --> S[Snapshot: text, sections, formatting, hash]
  P[Style profile and governance] --> R[Resolved policy]

  S --> ST[STYLE, runs by itself, no AI]
  R --> ST
  S --> STR[Shared structure]
  STR --> TL[Local Tone checks, no AI]
  R --> TL

  STR --> C{Send: consent and confirmation}
  C --> TA[TONE with AI: profile sections, compare with baseline, second look]
  R --> TA
  C --> X[SUBSTANCE: general model reads each section into claims]

  X --> V[Quotes checked, bad claims set aside]
  V --> PB[Same claims merged by code]

  PB --> N[Route 1: normalise values, dates, units]
  N --> I[Nine indices]
  I --> K[C1-C10 pick candidates by shared id or exact wording]
  K --> D[Code compares, then gates]
  D -->|unclear| Q[Decision model, one bounded retry]
  D --> O1[Issues]
  Q --> O1

  V --> A[Route 2: sentences paired by shared words]
  A --> AW[Read from the words by code]
  A --> AM[Pairs put to a model, score cut-offs]
  AM --> VP[Value pairs, shown as C2 or C3]
  AM --> AF[Argument findings]
  AW --> AF

  O1 --> VF[Quote and value re-check, second model confirms]
  VP --> VF
  AF --> CF[Second model confirms]

  ST --> L[One findings list, related items linked]
  TL --> L
  TA --> L
  VF --> L
  CF --> L
  L --> CH[Change plan, author approves]
  CH --> RA[revisionAdapter: tracked change in Word]

  classDef starved fill:#fde7e9,stroke:#c50f1f,color:#000
  classDef added stroke-dasharray: 5 5
  class I,K,D,Q,O1 starved
  class TL,A,AW,AM,VP,AF,CF added
```

## What reaches route 1

| Live run                     | C1-C10 candidates       | Settled by code | Asked of the decision model |
| ---------------------------- | ----------------------- | --------------- | --------------------------- |
| Second report, original code | 1                       | 0               | 1                           |
| Test pack, original code     | 76, of which 68 were C5 | 16              | 60                          |
| Test pack, after round 1     | 8                       | 0               | 6                           |

All seven conflicts that C5 showed on the test pack were false.

Across 1,287 stored claims, no claim had a subject id or an event id, 11% had a value, 3% a scenario
and 1% a date context. The prompt makes these fields optional. The indices join on them.
