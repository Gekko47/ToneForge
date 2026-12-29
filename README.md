# ToneForge

ToneForge is a Microsoft Word task-pane add-in that checks a document in three ways
and helps its author correct what they agree with. Its main focus is **expert
reports for legal proceedings**. Other documents work too.

> **This page describes ToneForge as it will be when complete. It is not
> finished or released.** Much of what follows is built but not proven, some is
> not built, and some awaits a decision. No Word host has fully passed manual
> verification, Tone and Substance are uncalibrated and unproven on real documents
> with a live model, and production credential custody is undecided.
> [`docs/completion-outcomes.md`](docs/completion-outcomes.md) sets the bar and
> [`ROADMAP.md`](ROADMAP.md) holds the current status.

## The three reviews

| Engine        | Question it asks   | What finished means                                                                           | Where it will run                               |
| ------------- | ------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Style**     | How is it written? | Words, capitals, abbreviations and similar conventions are uniform                            | On your computer, by fixed rules, with no AI    |
| **Tone**      | How does it sound? | Tone suits each part of the document and does not swing between paragraphs                    | Measurable checks on your computer; AI for more |
| **Substance** | What does it say?  | The facts written in the document agree with each other. Nothing is checked against the world | Sums and dates on your computer; AI for more    |

Style and the local checks will need no setup, provider or permission.

## What ToneForge will do

### Style

- List every mixed convention with its forms, counts and places: spelling,
  hyphens, capitals, abbreviations, numbers, dates, money, units, punctuation,
  citations and layout.
- Make a whole group uniform in one decision, and list any place it cannot change
  safely. Quotations, names, code and your exceptions are left alone.
- Find unfinished text such as `[TBC]`, doubled words and broken references.
- Treat a party or role name as one thing, and check that cited sources match
  your document list.

### Tone

- Work out what each section is for, and let you correct it, so that a firm
  conclusion is not treated like an opinion in a chronology.
- Find sudden changes between paragraphs and gradual drift across the document.
- Question loaded or advocacy wording, opinion worded as fact, legal conclusions,
  uneven treatment of the parties and uneven certainty.
- Show the passage, what differs, what it was compared with and why.

### Substance

- Find conflicting amounts, dates, durations, names, terms and statements,
  including direct denials and summaries that disagree with the body.
- Check arithmetic: table totals, percentages, days between dates, heads of claim
  and delay windows.
- List each question asked and where it is answered, each opinion with no basis
  found, and each assumption that changes or is relied on.
- Quote both statements exactly. It will never say which is right.

### The whole report

- **Footnotes against the text**, when you turn it on. Notes are read, never
  changed.
- **Automatic numbering:** skipped or repeated numbers and references that point
  nowhere. You repair numbering in Word.
- **Report requirements** under rules you select (Practice Direction 35, the CIArb
  Protocol, the IBA Rules). Each item is found or not found. It will never say a
  report is compliant.
- **Comparison with an earlier report or joint statement**, showing changes of
  view that may need explaining.

## How you will use it

| Place           | What it holds                                               |
| --------------- | ----------------------------------------------------------- |
| **Full review** | Every finding in one list, with tabs for each engine        |
| **Selection**   | A review of the text you selected                           |
| **Profile**     | One profile covering **Style**, **Tone** and **Protection** |
| **Settings**    | **AI**, **General** and **Help**                            |

- **See results at once.** The pane opens on the review, and _Fix first_ sits above
  _Worth a look_.
- **Stay in control.** Every change is previewed, then applied as a tracked change
  that you approve. You can fix it yourself, write a replacement or skip.
- **Trust the result.** A partial or failed run never reads as clean: unread parts
  are named. Confidence is stated in plain words, not percentages.
- **Set up a profile quickly.** Learn from the open document or a sample, start
  blank, or use a UK expert report profile. Keep or change each choice before you
  select **Use now**, and go back to any earlier version.
- **Use it your way.** Keyboard and screen reader, 320 to 600 px, 400% zoom, and
  light, dark and high contrast (WCAG 2.2 AA).

Word on Windows and Word on the web in Chrome and Edge are the hosts to be passed,
each with both manifests. Support for Word on Mac is undecided.

## What it will not do

- Score a document, rate bias or certify compliance.
- Check facts against outside sources or read the documents you cite.
- Judge whether an opinion or method is right, give legal advice or choose the
  correct figure.
- Rewrite passages on its own, or replace Word's grammar checker.

A finding is a question for you. Findings may be read by the other side, so they
say what was compared and what differs, not who is right.

## Privacy

- Document text will leave your computer only for a feature you have allowed.
- The add-in will keep no document text and no provider keys.
- After the first send, re-checks will send only changed text and what it is
  compared with.
- A file you compare against will be read on your computer and never saved.

See [`docs/privacy-security.md`](docs/privacy-security.md). Today, local
development keeps `.env` credentials in the webpack Node process, and production
browser-held credentials are not claimed as supported.

## When it counts as finished

Every outcome in [`docs/completion-outcomes.md`](docs/completion-outcomes.md) must
have its test run and recorded. Automated tests alone never prove behaviour in
Word, AI quality or ease of use. The main targets, on real anonymised expert
reports, are below. The owner confirms them after the first real run.

| Measure                                            | Target            |
| -------------------------------------------------- | ----------------- |
| Style: findings correct / differences found        | 95% / 95%         |
| Substance: findings correct / differences found    | 90% / 80%         |
| Tone: findings correct / differences found         | 80% / 70%         |
| Changes that write the wrong text                  | 0 in at least 200 |
| First Style result, 10,000 / 50,000 words          | 3 s / 10 s        |
| First-time users completing each main task unaided | 4 of 5            |

For what works now, read the [user guide](docs/user-guide.md).

## Example

<img src="docs/images/full-review.png" width="360" alt="The Full review pane listing 11 findings on a sample report: three for Substance, such as a sum that does not add up; three for Tone, such as loaded wording; and five for Style, such as mixed spelling and an unfinished passage.">

_The **Full review** pane as built today, on a short invented expert report. All
11 findings come from checks that run on your computer, with no AI and no profile.
The picture was taken in a browser with a stand-in for Word, so it is not evidence
of how the pane behaves in Word._

## Development

You need Node.js 26 ([`.nvmrc`](.nvmrc) pins `26.12.1`), npm 12.0.2 or later, and
Microsoft Word.

```bash
npm install
npx office-addin-dev-certs install --machine   # once: trust the localhost certificate
npm run sideload                               # start the dev server and open Word
```

Open the ToneForge task pane in Word. When you have finished, run `npm run stop`.
For local live-provider testing, copy `.env.example` to `.env`. Never commit it.

| Manifest                                                       | Start                   | Stop                |
| -------------------------------------------------------------- | ----------------------- | ------------------- |
| [`manifest.xml`](manifest.xml) (add-in only, default)          | `npm run sideload`      | `npm run stop`      |
| [`manifest.json`](manifest.json) (unified, canonical manifest) | `npm run sideload:json` | `npm run stop:json` |

Both manifests share one add-in Id, so stop the current one and close every Word
window before switching. The unified manifest needs a Microsoft 365 work or school
account. [`docs/onboarding.md`](docs/onboarding.md) covers sign-in, debugging and
troubleshooting.

| Command                 | What it does                                             |
| ----------------------- | -------------------------------------------------------- |
| `npm run dev`           | Serve the pane at `https://localhost:3000/taskpane.html` |
| `npm run build`         | Production build                                         |
| `npm run test`          | Run the Vitest suite                                     |
| `npm run test:budgets`  | Run the tests that enforce performance budgets           |
| `npm run typecheck`     | TypeScript checks                                        |
| `npm run lint`          | ESLint with no warnings allowed                          |
| `npm run validate`      | Check both manifests (`-- --offline` skips the XML call) |
| `npm run verify`        | The full repository gate                                 |
| `npm run release:check` | The human-evidence release gate                          |

A passing `verify` is not a release. `release:check` stays blocked until the Word
host, accessibility, large-document and credential-custody evidence is recorded.

## Documentation

| Document                                               | Contents                            |
| ------------------------------------------------------ | ----------------------------------- |
| [User guide](docs/user-guide.md)                       | Using the add-in as built           |
| [Completion outcomes](docs/completion-outcomes.md)     | What must be true, and proved       |
| [Roadmap](ROADMAP.md)                                  | Current status and release gates    |
| [Onboarding](docs/onboarding.md)                       | Setup, sideloading, troubleshooting |
| [Architecture](docs/architecture.md)                   | Module boundaries and data flow     |
| [Decision log](docs/decision-log.md)                   | Architectural decisions             |
| [Substance engine](src/analysis/consistency/README.md) | The cross-report consistency checks |

## Contributing

Work on a branch and use conventional commit messages with the scopes in
[`commitlint.config.cjs`](commitlint.config.cjs). The commit body says why.
[`CLAUDE.md`](CLAUDE.md) sets out the project's hard rules.

## License

[MIT](LICENSE)
