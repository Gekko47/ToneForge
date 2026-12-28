# ToneForge UX State Matrix

## Production taskpane contract

The production main view is a compact governance workflow, not a developer
dashboard. It presents one current document-readiness state at a time:
not started, scanning, fresh, clean, stale, incomplete, or failed. Coverage
means that the requested in-scope content was inspected without unexpected
processing gaps; it does not mean that zero findings exist or that unsupported
and protected areas were silently included. The review page presents findings
as flat type rows that open a one-finding overlay with Accept, Accept all of this
type, Skip, and Ignore actions. AI Review is isolated on its own page.
Safe Reformat is rendered above the findings, because it is the control that
produces the plan they display. Once Safe Reformat previews a plan, its report
is the single current Governance/findings source until Accept or a new scan
supersedes it. Reformat preview is not a mutation action; the overlay owns the
apply workflow. A fixed header contains a Fluent hamburger
navigation panel and, beneath it, the pane's own header: the page title as the
pane's single h1, a marker strip of pane-specific metadata (active style,
revision, last scan, issue counts, scan status), and an optional warning
(ADR-0138). The header and
Settings remain available on the
first-run profile setup state, so a user is not locked out of the AI Review
consent before they have a profile. Capability probes and coverage acquisition
diagnostics live in Troubleshooting; the tracked-editing preference is an
ordinary user setting on General Settings (ADR-0055) and Troubleshooting only
reports the current state. The
production taskpane contains no historical Stage 18 smoke controls; they were
removed in Phase 1 (ADR-0058).

This matrix covers the Phase C Word-native task-pane states. Status is always
communicated with text; colour is supplementary only. A disabled action is
listed with the service condition that must be satisfied before it can run.

| State                             | Trigger                                                                 | Expected visual/status                                                                                                                                                                                                                                                                                                       | Enabled actions                                   | Disabled actions                  | Service state                                                                                                |
| --------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Initial loading                   | Task pane opens                                                         | “Loading…” visual busy text (`aria-busy="true"`); no separate live region is added                                                                                                                                                                                                                                           | None                                              | Scan, AI review, Apply            | Office initialization pending                                                                                |
| No profile                        | Pane opens without an active profile                                    | Plain-language setup message                                                                                                                                                                                                                                                                                                 | Open Style profile                                | Scan, Apply                       | No active StyleProfile                                                                                       |
| Scanning                          | Scan now or initial observer scan                                       | Live status with last scan time                                                                                                                                                                                                                                                                                              | View findings when results exist                  | Apply while scan is running       | Document observer scanning                                                                                   |
| No findings                       | Scan completes with no findings                                         | “Style scan complete. No findings.” is spoken                                                                                                                                                                                                                                                                                | Scan now                                          | View findings when empty          | Findings array empty                                                                                         |
| Open findings                     | Scan returns findings                                                   | Mandatory/advisory counts and category list                                                                                                                                                                                                                                                                                  | Open a type row, Go to text, Accept, Skip, Ignore | Apply without preview             | Findings available                                                                                           |
| Finding card                      | User opens findings                                                     | Category, source, severity, explanation, actual/expected, location                                                                                                                                                                                                                                                           | Go to text, Accept, Skip, Ignore                  | Unsupported navigation            | Finding is in current run                                                                                    |
| Coverage complete                 | Requested scope has no unexpected processing gaps                       | “Coverage Complete” and scope-qualified language                                                                                                                                                                                                                                                                             | Normal review actions                             | None                              | `CoverageReport.complete === true`; technical details in Troubleshooting                                     |
| Coverage incomplete               | An unexpected required node or processing window gap remains            | “Coverage Incomplete” and reason text                                                                                                                                                                                                                                                                                        | Re-scan, inspect exclusions                       | Plan-level Apply                  | `CoverageReport.complete === false`                                                                          |
| Stale findings                    | A refresh fails, or the document changed and the re-scan has not landed | “Findings are stale” and re-scan prompt. A scheduled re-scan does **not** raise this: a banner that appears and clears inside the debounce window describes a transient state, not a problem                                                                                                                                 | Re-scan now                                       | Apply stale results               | `DocumentObserverStatus.stale`; a scheduled scan is not staleness (ADR-0067)                                 |
| No plan                           | No preview has been built                                               | “No changes to review.”                                                                                                                                                                                                                                                                                                      | Scan now                                          | Accept, Accept all                | No ChangePlan                                                                                                |
| Plan built, no findings reviewed  | A preview plan exists but no finding has been accepted                  | Flat type rows with icon, label, and count. Accept is available per finding.                                                                                                                                                                                                                                                 | Open a type row, Accept, Skip, Ignore             | Accept with incomplete coverage   | The plan contains no accepted finding. Accept writes immediately (ADR-0141)                                  |
| Finding overlay open              | A type row is opened                                                    | One finding at a time with Accept, Accept all of this type, Skip, Ignore. N remaining count and prev/next arrows. A disabled Accept states its reason as visible text above the actions.                                                                                                                                     | Accept, Accept all of this type, Skip, Ignore     | Accept with incomplete coverage   | Coverage is incomplete — Accept and Accept all are disabled, and the reason is visible above them (ADR-0069) |
| Accept succeeded                  | Orchestrator verified and applied one change                            | “Change applied.” Overlay advances to the next finding in the group.                                                                                                                                                                                                                                                         | Review next finding, Accept all of this type      | Accept same stale plan            | Mutation path completed                                                                                      |
| Accept all succeeded              | Orchestrator verified and applied every change of the group             | “Applied {n} change(s) of this type.” Overlay closes.                                                                                                                                                                                                                                                                        | Review remaining types, Scan again                | Accept same stale plan            | Mutation path completed                                                                                      |
| Apply refused                     | Hash mismatch, conflict, or gate refusal                                | Plain-language refusal reason                                                                                                                                                                                                                                                                                                | Re-run preview, Retry Accept                      | Accept stale plan                 | Orchestrator refusal                                                                                         |
| AI provider missing               | No approved provider or development broker available                    | Deterministic-only message                                                                                                                                                                                                                                                                                                   | Allow, deterministic actions                      | All AI review actions             | No usable `ProviderConnection`; the registry falls back to the offline mock                                  |
| Consent absent                    | AI entry point selected without opt-in                                  | Consent explanation, with the allow button on the spot (ADR-0209)                                                                                                                                                                                                                                                            | Open LLM Settings, deterministic actions          | AI review actions                 | Explicit raw-text consent absent                                                                             |
| Selection unsupported             | Host cannot expose selection                                            | Capability explanation                                                                                                                                                                                                                                                                                                       | Paragraph/document entry when available           | Review selection                  | `supportsSelection === false`                                                                                |
| Paragraph unsupported             | Host cannot resolve paragraphs                                          | Capability explanation                                                                                                                                                                                                                                                                                                       | Selection/document entry when available           | Review paragraph                  | `supportsParagraphResolution === false`                                                                      |
| Host cannot apply tracked changes | Probe reports `supportsRevisions === false`, or tracked editing is off  | The main page states which, and Apply is rendered unavailable with the same reason rather than failing on click                                                                                                                                                                                                              | Preview, review, Scan now                         | Apply                             | `applyReadiness` — the preference and the host verdict are separate facts with different remedies            |
| Word host unavailable             | A scan fails because the Office runtime is gone                         | "Word is unavailable", stating that the document has not changed                                                                                                                                                                                                                                                             | Scan again                                        | Apply                             | `DocumentObserverStatus.hostUnavailable`; distinct from stale findings, which need a re-scan instead         |
| AI run panel                      | Substance page                                                          | One run panel derives its state from the persisted consent flag, provider availability and running state: inline Allow when consent is off, Connect when no provider is configured, destination/model/size disclosure and affirmative Send when ready, progress and Cancel when running. No unchecked box disables the work. | Allow, Connect, Send, Manage in Settings, Cancel  | Run without consent or a provider | `RunPanel` / `runPanelModel`; the engine's own consent gate refuses a second time                            |
| Navigation unsupported            | Host rejects range selection                                            | Logged safe no-op and user message                                                                                                                                                                                                                                                                                           | Return to findings                                | Unsupported Go to text            | Source locator cannot select range                                                                           |

## Places and header states (ADR-0192)

Four places replace the former twelve pages: Full review, Selection, Profile and Settings. The menu lists them. Sections
below that name an older page describe a tab: the style profile is Profile, Style; the tone profile (_Semantic Style_) is
Profile, Tone; _Governance_ is Profile, Protection; _LLM Settings_ is Settings, AI; _Troubleshooting_ is Settings, Help;
_Semantic Review_ is Selection.

| State                     | What the pane shows                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| Opened                    | Full review, checking the document                                                                   |
| First use                 | One line of help with **Got it**; it goes for good when pressed, and is hidden while a sheet is open |
| No profile                | **Add a profile** in the header of Full review and Selection. Nothing is called incomplete           |
| Profile in use            | Its name in the same place; pressing it opens the profile                                            |
| Profile or Settings       | Their tabs under the title                                                                           |
| Opened from another place | **Back to** that place; none when the pane opened there                                              |
| No AI connected           | Settings, AI says what is unavailable; Style is unaffected                                           |

## Profile page states (ADR-0194, ADR-0195)

One profile holds Style, Tone and Protection, and either of the first two may be not set. Each tab has the same picker and
menu: New profile, Rename, Copy, History, Delete.

| State                       | What the page shows                                                                                          | Reviews                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| No profile                  | **Add a profile** with four ways to start, on every tab                                                      | The document is compared with itself        |
| Profile in use              | Its settings as rows, each with its value. "Not set" is softer text                                          | Use the version in use                      |
| Row open                    | That setting in place of the rows. Focus goes to its title, and Back returns to the row                      | No change                                   |
| Changes waiting             | A bar beside each changed row, and "2 changes, Undo, **Use now**" at the foot                                | Still use the version in use                |
| A value that cannot be used | "One of these values cannot be used, so it was not saved."                                                   | No change                                   |
| Used, undone or gone back   | The outcome is spoken. Focus goes to the title of an open row, or to the picker                              | The next review uses the version now in use |
| Style not set               | **Add a style**, with the four ways to start                                                                 | Style compares the document with itself     |
| Tone not set                | **Add a tone**: Learn from a sample, or Standard settings                                                    | Tone compares the document with itself      |
| Row Word cannot fully read  | "2 not read in this Word version" on the closed row                                                          | Those parts are not checked                 |
| Learning a style            | What was learned, each with its count and a tick box. Mixed conventions are named and not set                | Nothing until used                          |
| Nothing learned             | "Nothing was used often enough to be sure. Try a longer sample."                                             | No change                                   |
| Learning a tone, no consent | **Send and learn** is off, and the reason is beside it with a way to Settings                                | Nothing is sent                             |
| Short sample                | Too short to learn from, or a tick box: "This is a short sample. Learn from it anyway."                      | Nothing is sent until pressed               |
| History                     | One list, newest first: date, what changed, and **Go back to this version**. Unused changes say "Never used" | Going back takes effect at once             |
| Deleting                    | A dialog names the profile and what goes with it. Afterwards the page says which is in use                   | Use the profile now in use                  |

## Protection states

Protection says what ToneForge may change without asking. Its rows are **Never change**, **What is checked** and **Rules**.

| State                      | What the page shows                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| No style in the profile    | "Everything is protected", with **Add a style**                                                         |
| Changes waiting            | The same bar as Style and Tone. They are kept when the pane closes                                      |
| Safety-critical turned off | A dialog names it and asks: "Yes, turn it off" or "Keep it protected"                                   |
| History                    | Its own versions, with each switch that changed. Going back asks first if it turns an important one off |
| Nothing left to check      | **Use now** is off, and the reason takes the place of the count                                         |
| Scope row excluded         | Its "must be checked" row is off, and text names the control that turns it back on (`aria-describedby`) |

## Semantic Review states

Semantic Review is the page the ribbon command opens. It sends the selected text
to a provider, so its states are about consent, cost and the host's write
capability rather than about a profile.

| State                   | Trigger                                  | Expected visual/status                                                                               | Enabled actions                                     | Disabled actions                                   | Service state                                                               |
| ----------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| Nothing read yet        | Arrival, or a read that has not happened | The scope card says nothing has been read, and reading is offered                                    | Use current selection                               | Review selection                                   | A local Word read; consent does not block it                                |
| Nothing selected        | The read found an empty selection        | "Nothing is selected. Select the paragraph you want reviewed."                                       | Use current selection                               | Review selection, Apply revision                   | `hasSelection: false` in the gate                                           |
| No profile              | No active semantic style                 | The blocker names the tone profile, with a button to it                                              | Use current selection                               | Review selection, Regenerate review                | `hasProfile: false` in the gate                                             |
| Consent or provider off | Either permission is withdrawn           | The blocker states which one, and says it is not covered by the other permissions                    | **Allow Selection** in place, or connect a provider | Review selection, Apply revision                   | Consent and provider reachability, re-derived from a strict boolean on load |
| Selection too long      | Over `MAX_REVIEW_SELECTION_CHARS`        | The cap is stated with the actual size, rather than the selection being silently shortened           | Use current selection, then narrow it in Word       | Review selection                                   | A stated refusal above the cap; a truncated review is not a review          |
| Review in flight        | The provider is being asked              | The button reads "Reviewing…"; nothing else is sent while it runs                                    | Keep original, once a proposal exists               | Review selection, Apply, Regenerate                | Caller cancellation is non-retryable; an internal timeout is retryable      |
| Proposal refused        | The local check protects something       | The hard and soft findings are listed with the values; Apply is disabled and the reason is beside it | Keep original, Regenerate review                    | Apply revision until the warnings are acknowledged | The check runs on this machine, before any write                            |
| Partial selection       | A partial range on a host without `set`  | Apply refuses with the host's cause and its remedy: select the whole paragraph                       | Keep original, regenerate with a whole paragraph    | Apply revision on this host                        | `supportsRangedReplacement: false`; the whole-paragraph path still works    |
| Revision applied        | The write succeeded and read back        | "The revision was written as a tracked change. Reject it in Word to undo it."                        | Read another selection                              | None                                               | The session outcome is recorded, with no document text and no document id   |

Every disabled control on both pages states its reason beside it, from one
registry (`src/taskpane/semantic/gates.ts`), so a button that is greyed out is
never indistinguishable from a button that is broken (ADR-0069). The pane keeps
one polite live region in `AnnouncementProvider`; page outcome sentences route
through its controller, and an assertive error uses its own visible `role="alert"`
paragraph instead (ADR-0062).

## Troubleshooting states

Troubleshooting answers two different questions, and the panel is the only place
both are answered in one place: what does this host support, and why is the pane
not doing what I expect. The second is derived by
`src/taskpane/troubleshooting/checks.ts`, a pure registry, so no other surface
can state a different reason for the same blocker (ADR-0069).

| State               | Trigger                             | Expected visual/status                                                                                                          | Enabled actions        | Disabled actions | Service state                                            |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------- | -------------------------------------------------------- |
| Blockers present    | One or more checks are true         | "Why something may not be working", one entry per true situation: the symptom, the cause, the remedy, and the control to change | Whatever the remedy is | None             | Only true situations are listed, most likely first       |
| No blockers         | Every check is false                | A plain statement that nothing is standing in the way, naming what was checked rather than asserting nothing is wrong           | Diagnose host          | None             | The absence of a listed problem is not a claim of health |
| Coverage incomplete | `CoverageReport.complete === false` | Names Analysis coverage diagnostics as the place the skipped parts are itemised, and says unsupported items are host limits     | Re-scan                | None             | A caller needing a specific node type must declare it    |

Every remedy names a control by its on-screen label and the page it lives on, for
example "General Settings → Scanning → Scan automatically as the document changes". A
remedy that does not say where to go is the same non-answer the panel was
already giving, one level of indirection further from the user.

## Provider connection states (Phase 4)

The LLM Settings page has its own state machine, separate
from document review. The rule that shapes it: **the pane never displays a
credential and never stores one.** A user can only see whether a connection
exists, what it is called, and what to do about it.

| State                   | Trigger                                                | Expected visual/status                                                                                                                                         | Enabled actions                             | Disabled actions                    | Service state                                                      |
| ----------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------ |
| Company                 | Not connected yet                                      | One list: OpenRouter, OpenAI, Claude. The address and key labels follow the choice                                                                             | Choose, enter a key, Connect                | None                                | `ProviderConnectionSettings` (ADR-0205)                            |
| Role unconfigured       | A role has no connection binding                       | Role card explains what Connect enables for that role; no model picker                                                                                         | Connect                                     | AI actions using that role          | No binding or connection for the role                              |
| Offline stub model      | A connection's provider is `mock`                      | ModelPicker states the offline stub answers every request itself and has no model to select                                                                    | Deterministic actions                       | Model selection                     | `provider === "mock"`                                              |
| Connecting              | Connect pressed with a valid URL and key               | Connect and Disconnect are disabled while the request runs; the key field is cleared immediately; a failure MessageBar appears above the action                | Retry Connect after failure                 | Connect, Disconnect while in flight | `phase` is `connecting` or `loadingModels`; no raw key retained    |
| Model list unavailable  | Connection exists; catalog is loading or absent        | Manual Model input, "Loading the models…" hint while loading, and a Load/Reload model list button; an unknown connection warns to disconnect and connect again | Load/Reload model list, type a model id     | Refresh model list while loading    | `ModelPicker` has no usable list for this connection               |
| Connected with list     | Catalog returned and bound to the same connection      | Connected MessageBar names provider and model; searchable Model combobox and Refresh model list are offered                                                    | Select or type a model, Refresh, Disconnect | Connect, key field                  | `ConnectionTestButton`, `ModelPicker`, and a matching catalog      |
| Decision model          | A model that only answers set questions is in the list | Second model: listed first, under "Decision models". First model: not listed; typing its name shows a warning that says where it can be used                   | Select or type a model                      | None                                | `acceptsDecisionModels` on `ModelPicker` (ADR-0196)                |
| Provider for this model | OpenRouter, with a model chosen                        | "Any provider", or the one chosen. The hint says who may receive the text. The list is read when it is opened; a failure says how to try again                 | Choose a provider, or any                   | None                                | `ModelHostPicker`; hidden while no model is chosen                 |
| Model list stale        | Catalog past its expiry                                | Warning says the model list is out of date and must be refreshed before choosing; the shell region announces the same sentence                                 | Refresh model list, select a model          | None beyond the stale refresh       | `resolveCatalogStatus === "stale"`                                 |
| Catalog empty           | Provider returned zero models                          | No model list returned; the manual Model input and Load model list remain available                                                                            | Load model list, type a model id            | Model combobox                      | Catalog resolved with no options                                   |
| Gateway unreachable     | Transport or non-GatewayError failure                  | "Could not reach the provider gateway. Check that the local broker is running."                                                                                | Retry Connect                               | Model list                          | No connection persisted, or existing connection retained           |
| Gateway error           | GatewayError mapped by `describeGatewayError(kind)`    | Stable code-owned sentence for the error kind (never the raw transport message); shown above the action and linked by `aria-describedby`                       | Retry Connect                               | Model list                          | No connection persisted for a refused key                          |
| Disconnect confirmation | Disconnect pressed                                     | Dialog warns the credential cannot be undone without entering the API key again                                                                                | Cancel, Disconnect                          | Connect                             | Connection exists                                                  |
| Disconnected            | Disconnect confirmed, or the gateway call failed       | Connect form returns with key field; model picker is withdrawn                                                                                                 | Connect                                     | Disconnect, model list              | No connection; the local record is cleared even if the call failed |

Two of these are deliberate rather than incidental:

- **A failed disconnect still clears the local record.** Leaving a
  `connected` record behind after the user pressed Disconnect would leave the
  pane claiming a working credential the gateway has already dropped.
- **A model catalog for a different connection is discarded, not displayed.**
  Otherwise the dropdown would offer models the current credential cannot use.

Every status is text. Colour is supplementary, and the destructive disconnect
warning is announced, not merely coloured.

## Consistency review states (Phase 5)

The consistency engine has its own entry point, its own consent, and its own
states. It never borrows a state from the spot or full-document review, because
a user who reached one of those has not agreed to this.

| State                        | What the user sees                                                                                                                                                                                    | What the add-in does                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consent off                  | The run panel offers the inline **Allow** switch and the Substance disclosure. No Send button is rendered and the local document is not read yet.                                                     | Sends nothing. Allow grants the persisted flag through the single consent writer and records `via: "run-panel"`                                                 |
| No provider                  | "Connect an AI provider" opens **AI providers and features** with a return path back to Substance. Consent, when on, reads "Allowed on <date> · Manage in Settings" or "Allowed (date not recorded)". | Sends nothing and reads no document                                                                                                                             |
| Ready                        | Destination provider/model, word count, "Exact text is sent, nothing is stored.", body-text exclusions, duration note, and **Send N words and review**.                                               | The local size read sends nothing. Send is the only creator of the run confirmation; its request derives `allowUnredacted` from it and always starts extraction |
| Running                      | Named phase, a live percentage, and **Cancel review**; progress announces through the shell live region.                                                                                              | Segments, compares, adjudicates, consolidates; re-checks cancellation between every candidate                                                                   |
| Revoked mid-run              | Progress stops and a settled notice says consent was revoked in **AI providers and features**, the run stopped, and cached document text was cleared; the Allow switch returns.                       | Aborts the run, clears captured text and any pending result; no report is produced                                                                              |
| Cancelled mid-run            | Progress stops; a settled visible notice says the run was cancelled, that results are partial, and that it did not complete the review; no clean finish is shown                                      | Discards the run entirely; no report is produced                                                                                                                |
| Document changed mid-run     | An error naming the stale document                                                                                                                                                                    | Discards the report rather than reporting against text the user is no longer looking at                                                                         |
| Complete, conflicts found    | Coverage first, then each issue with **both** compared statements, both section names, and a confidence percentage                                                                                    | Changes nothing in Word                                                                                                                                         |
| Complete, partial coverage   | Coverage leads with "not a complete review"; the empty state says to check the coverage above before treating it as clean                                                                             | Reports what it found and what it did not                                                                                                                       |
| Deterministic-only run       | States plainly that no language model was used; reports the blocker when extraction did not run                                                                                                       | Sends nothing without a provider and the Send confirmation; sets `usedModel: false`                                                                             |
| Consistency issue (advisory) | Labelled advisory only, and stated as unable to change anything on its own                                                                                                                            | Bridge sets `actionable: false`; the planner produces no change from it                                                                                         |

The reporting rules above are the load-bearing part. A consistency engine's
failure mode is not crashing — it is producing a confident, wrong, or partial
result that reads as complete.

## Review workspace states (findings UX)

One page holds four lens tabs over one store. The list stays mounted while a finding or a list sheet is open.

| State                             | What the pane shows                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Style running                     | "Checking the document…"                                                                                                                   |
| Style error                       | The reason as an alert and **Try again**                                                                                                   |
| Results                           | _Fix first_, _Worth a look_; 40 rows, then **Show 40 more**                                                                                |
| Minor, explained, style, coverage | Links below the list, each opening a list sheet                                                                                            |
| Empty                             | "No differences found in …" or "All done here."                                                                                            |
| Warning strip                     | The first that applies: tracked editing off, items changed, tone out of date, limited coverage, no profile                                 |
| Tracked editing off               | No row offers a change; a decision that writes is replaced by **Turn on tracked editing**                                                  |
| Decision made                     | The next open item; a result line with **Undo** (status) or **View** (document change). A group also has **Take back**; a refusal says why |
| Change in progress                | The buttons that write are unavailable, with "Checking the document after the last change…"                                                |
| Document edited                   | Style is scanned again by itself; an open finding stays open                                                                               |
| Another lens chosen               | A finding or list sheet that the lens does not show is closed                                                                              |
| Decision refused                  | The same item, with the refusal as an alert                                                                                                |
| Text changed                      | "This text has changed." and **Re-check** in place of the decision                                                                         |
| Fix it myself                     | The passage is selected in Word; **Re-check** and **Back**; then the result, on the sheet                                                  |
| Unsaved wording                   | **Esc** or Back asks "Discard your wording?"                                                                                               |
| Skipped, dismissed                | **Reopen** in the sheet and in the _Skipped_ view                                                                                          |
| Fixed                             | Kept as read-only after a verified change or applied replacement                                                                           |

### Added on 28 December 2026 (ADR-0208, ADR-0209)

| State                     | Trigger                                      | Shows                                                                            | Next step                             |
| ------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------- |
| Footnotes not checked     | A profile is in use and the check is off     | "Footnotes: not checked." in **What was checked**                                | The switch beside it                  |
| Footnotes, no profile     | No profile                                   | The same, and that a profile is needed first                                     | Add a profile                         |
| Section purposes          | Tone has measured a report with headings     | **What each section is for**: each section with the purpose given to it          | Choose another; Tone is checked again |
| Part of Substance missed  | Sections or statements were not read         | The names of up to two sections and how many more, or the first reason           | Run Substance again                   |
| Disputed pair left out    | A second model disagreed and few words match | Counted in **What was checked**, never listed                                    | None needed                           |
| Model cannot keep to form | The chosen model cannot promise the format   | "This model cannot promise answers in the form ToneForge reads. Choose another." | Choose from **Tested with ToneForge** |
| Words changed since Send  | Words differ from those Substance read       | "The document has changed since the AI read it."                                 | **Re-check**                          |
| A run failed              | The provider refused, was busy or stopped    | "Substance did not finish:" and why, in plain words                              | What to do, in the same line          |

## AI run states (findings UX)

| State             | What the pane shows                                                                    | Sends                        |
| ----------------- | -------------------------------------------------------------------------------------- | ---------------------------- |
| Nothing allowed   | One line, **Add Tone and Substance**; the panel is open on the Tone and Substance tabs | Nothing                      |
| No provider       | **Connect an AI provider**                                                             | Nothing                      |
| Ready             | Destination, model, size, what is excluded, **Send N words and review**                | Nothing until Send           |
| Running           | One line per lens with stage and count, **Cancel review**                              | Passages                     |
| Partial failure   | The failed lens's reason and **Try again**; other results stay                         | —                            |
| Consent withdrawn | Work stops and that lens's results are cleared                                         | Nothing                      |
| Grant held        | **Stop AI re-checks**                                                                  | Changed passages on re-check |

Dates and sums (ADR-0187) are listed under **All** and **Substance** in every one of these states, marked "Worked out on
this computer", because they come from the Style scan. Withdrawing consent does not clear them.

The Tone findings made with no AI (ADR-0188) are listed the same way under **All** and **Tone**, marked "Found on this
computer". With only these, an empty Tone tab shows the panel for the AI review and never says that nothing was found.

Substance's findings on questions, reasons and assumptions (ADR-0189) are marked "Found by AI", or "Found by comparison"
where the words alone show it. They go when consent is withdrawn. **Questions and answers** and **Assumptions** open from
below the list on **All** and **Substance**:

| State                           | What the sheet shows                                               |
| ------------------------------- | ------------------------------------------------------------------ |
| Answer found                    | "Answered", up to three passages and "and N more"                  |
| None found, report read whole   | "No answer found", and a finding                                   |
| No usable reply, or part unread | "Could not tell", and no finding                                   |
| Corrected by the author         | The new state, "marked by you"; **Not a question** removes the row |
| Word cannot select the passage  | The reason at the top of the sheet                                 |
| None listed                     | No link. _What was checked_ says that no questions were found      |

**Report requirements** and **Compare with an earlier report** (ADR-0190) open from the same place once the document has been
scanned. Neither needs a provider or permission. Asking an AI about opinions does need both (ADR-0203).

| State                 | What the sheet shows                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------- |
| No rules ticked       | The three sets of rules, and nothing else                                                   |
| Rules ticked          | _To check_, _Needed only in some reports_ and _Found_, with a note on its limits            |
| Set wording differs   | The wording found, and the sentences that are missing                                       |
| No earlier file       | **Choose a Word file**, and what happens to it                                              |
| Reading               | **Reading…**, and the button is off                                                         |
| File cannot be read   | Why, in one sentence, with the button ready to use again                                    |
| Compared              | The file name, the counts, and each change with both passages                               |
| Document edited since | The comparison is made again while the sheet is open                                        |
| Opinions not settled  | How many, and one next step: **Connect**, allow, or **Send**, with what is sent and to whom |
| Asking the AI         | The button to stop                                                                          |
| AI has answered       | Changed opinions join the list, reworded ones leave it, and any not read are counted        |

## Review selection result (findings UX)

| State               | What the pane shows                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Proposal            | What differs, the revision (**Changes** / **Final**), one preservation line, _Full assessment_ closed |
| Edited              | The edit is checked again; **Restore suggested text**                                                 |
| Hard failure        | **Apply revision** disabled with its reason                                                           |
| Soft warning        | A tick is required                                                                                    |
| Tracked editing off | **Turn on tracked editing** in place of **Apply revision**                                            |
| Nothing proposed    | "Nothing to change", "No rewording suggested" or "The suggestion could not be used", and the reason   |

## Style variant settings (Batches 19, 27, 29 and 30)

| State                         | Trigger                                                | Expected visual/status                                                                                                                                 | Enabled actions      | Disabled actions        | Service state                                                                                                                               |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Spelling internal consistency | Settings editor opens variant controls                 | Toggle “Check that spelling is the same throughout” is on from the effective default `true`; turning it off stores `internalConsistency: false`        | Toggle, save profile | —                       | `resolveVariants` default `true`; `writeVariantValue` deletes the field at default                                                          |
| Locale policy                 | Profile locale is set and the toggle is turned on      | Toggle “Check spelling against the language above” is off by default and stores only when true; policy applies only for qualifying locales             | Toggle, save profile | —                       | `resolveVariants` default `false`; en-US `-ize`, en-GB/en-AU/en-NZ/en-IE `our/re/yse/ll/ogue`; `-ise` outside en-US and en-CA internal-only |
| Spelling exceptions           | Author enters one exception per line                   | Textarea trims and drops blank lines and caps at 200 entries; clearing the list deletes the field and empty section                                    | Edit, save profile   | Save beyond 200 entries | `writeVariantStringList` sparse write; `configuredExceptions` exempts entries case-insensitively                                            |
| Preferred spelling families   | Author picks a form for any family                     | Nine family dropdowns (Not set, or either form shown as a word); choosing Not set deletes that key and the section when empty                          | Choose, save profile | —                       | `writeVariantPreference` sparse write; `profilePatch` adoption writes `variants.spelling.preferred.<family>`                                |
| Citation internal consistency | Settings editor opens variant controls                 | Toggle “Check that citations are written one way” is on from the effective default `true`; turning it off stores `internalConsistency: false`          | Toggle, save profile | —                       | `resolveVariants` default `true`; `writeVariantValue` deletes the field at default                                                          |
| Citation style preference     | Author picks a citation style or undeclared            | Dropdown “Citation style” offers Not set, Author-date (Smith, 2020), Numeric [1] and Footnote; Not set stores nothing and deletes the empty section    | Choose, save profile | —                       | `resolveVariants` default `none`; `profilePatch` adoption maps author-date/numeric groups to `variants.citation.style`                      |
| Usage contraction policy      | Settings editor opens variant controls                 | Dropdown “Contractions” offers Not set, Allowed and Avoid; choosing Avoid stores `contractions: "avoid"` and Unspecified deletes the field and section | Choose, save profile | —                       | `resolveVariants` default `unspecified`; `allow` is inert; `USAGE_SCANNER` uses the closed contraction list                                 |
| Usage convention heuristics   | Author sets first-person, fragment or passive to Avoid | First-person offers Not set, Allowed and Avoid; fragments and passive expose conservative heuristics and report `possible_inconsistency` with caveats  | Choose, save profile | —                       | `language/usageConventions` report-only; fragments use a closed verb list and length limit; passive uses be + closed irregular participles  |

## Phase 0 workflow and trust contract

- First run without an active profile opens a plain-language Style Profile setup
  state; scan and plan actions are unavailable until a profile exists.
- A Finding card cannot mutate Word. **Review** records that the finding has
  entered the review state; it does not create a plan or claim that a mutation is
  ready. **Ignore** stores a versioned finding fingerprint that excludes
  generated UUIDs. Central plan navigation and selection context are Phase 2 B23
  work.
- `ReformatPanel` is not a rendered surface. Deterministic Review holds the
  previewed `ChangePlan` and opens findings in the review overlay; **Accept** and
  **Accept all of this type** call the single reviewed-plan path
  (`applyReviewedPlan`) after re-checking freshness, conflicts, protection, and
  host support. **Skip** records a review-session decision and **Ignore** stores
  a versioned fingerprint; both render outcome text and announce it through the
  pane's single shell live region.
- Coverage is complete only when the requested scope has no unexpected processing
  gaps. Declared unsupported containers and protected exclusions remain visible
  in the report but do not imply that the requested scope was incomplete.
- Acquisition counts, acquisition diagnostics, and technical coverage details
  belong in Troubleshooting. Go-to-text operations expose a user-visible result
  while the Word host is working.

## Apply, settings and shell states

| State                      | Trigger                                       | Expected visual/status                                                                                                                              | Enabled actions                                     | Disabled actions                             | Service state                           |
| -------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------- | --------------------------------------- |
| Capability not verified    | Strict Apply starts                           | Apply performs a fresh host probe and reports support per required operation                                                                        | Preview, Troubleshooting, Back                      | Unsupported Apply                            | Per-Apply preparation is mandatory      |
| Tracked editing disabled   | General Settings toggle is off                | Plain-language disabled state naming General Settings; preview remains available; Apply is unavailable with the reason attached                     | Preview, enable tracked editing in General Settings | Apply                                        | Adapter is disarmed                     |
| Debugging view             | Troubleshooting is opened                     | Technical inspection is isolated and clearly labeled as troubleshooting; the tracked-editing state is reported here but changed in General Settings | Probe, diagnose, open General Settings              | Unmanaged edits                              | Managed Track Changes remains mandatory |
| Theme selection            | User chooses and saves system, light, or dark | Committed choice updates Fluent and CSS palettes and persists across reloads                                                                        | Save/cancel Styling, all workflow actions           | Other General Settings saves until committed | Theme preference is available           |
| General Settings isolation | User edits one General Settings section       | Only that section becomes dirty and can save/cancel independently                                                                                   | Relevant section save/cancel                        | Other section save actions                   | Drafts remain local to their section    |
| Navigation                 | Hamburger pressed or Escape/overlay dismiss   | Fluent panel exposes active destination and returns focus to the trigger                                                                            | Navigate, dismiss                                   | Closed panel actions                         | Drawer is modal and responsive          |

## Accessibility requirements

- Every actionable control has an accessible name and keyboard focus.
- Finding content and actions are exposed in DOM order.
- The pane keeps one polite live region in `AnnouncementProvider`; status and
  refusal copy routes through its controller rather than adding per-surface
  regions.
- Assertive inline error states use `role="alert"` where documented.
- Disabled controls expose an adjacent text explanation, not colour alone.
- Navigation returns focus predictably to the task-pane control after preflight.
