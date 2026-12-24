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
LLM Settings/General Settings/Troubleshooting navigation remain available on the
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
| No findings                       | Scan completes with no findings                                         | “No open governance findings.”                                                                                                                                                                                                                                                                                               | Scan now                                          | View findings when empty          | Findings array empty                                                                                         |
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
| AI provider missing               | No approved provider or development broker available                    | Deterministic-only message                                                                                                                                                                                                                                                                                                   | Open LLM Settings, deterministic actions          | All AI review actions             | No usable `ProviderConnection`; the registry falls back to the offline mock                                  |
| Consent absent                    | AI entry point selected without opt-in                                  | Consent explanation                                                                                                                                                                                                                                                                                                          | Open LLM Settings, deterministic actions          | AI review actions                 | Explicit raw-text consent absent                                                                             |
| Selection unsupported             | Host cannot expose selection                                            | Capability explanation                                                                                                                                                                                                                                                                                                       | Paragraph/document entry when available           | Review selection                  | `supportsSelection === false`                                                                                |
| Paragraph unsupported             | Host cannot resolve paragraphs                                          | Capability explanation                                                                                                                                                                                                                                                                                                       | Selection/document entry when available           | Review paragraph                  | `supportsParagraphResolution === false`                                                                      |
| Host cannot apply tracked changes | Probe reports `supportsRevisions === false`, or tracked editing is off  | The main page states which, and Apply is rendered unavailable with the same reason rather than failing on click                                                                                                                                                                                                              | Preview, review, Scan now                         | Apply                             | `applyReadiness` — the preference and the host verdict are separate facts with different remedies            |
| Word host unavailable             | A scan fails because the Office runtime is gone                         | "Word is unavailable", stating that the document has not changed                                                                                                                                                                                                                                                             | Scan again                                        | Apply                             | `DocumentObserverStatus.hostUnavailable`; distinct from stale findings, which need a re-scan instead         |
| AI run panel                      | Substance page                                                          | One run panel derives its state from the persisted consent flag, provider availability and running state: inline Allow when consent is off, Connect when no provider is configured, destination/model/size disclosure and affirmative Send when ready, progress and Cancel when running. No unchecked box disables the work. | Allow, Connect, Send, Manage in Settings, Cancel  | Run without consent or a provider | `RunPanel` / `runPanelModel`; the engine's own consent gate refuses a second time                            |
| Navigation unsupported            | Host rejects range selection                                            | Logged safe no-op and user message                                                                                                                                                                                                                                                                                           | Return to findings                                | Unsupported Go to text            | Source locator cannot select range                                                                           |

## Home command centre states

Home is the routing hub: it reads workflow state and owns none (ADR-0132). Each
of its three `ReviewModeCard`s states one status, two metadata lines and one
primary action, and the card that owns the destination is the card that renders
the route. Home carries no page-level status pill — the header marker strip is
the pane's one status signal, and a second one below it read as a separate
opinion on the same fact.

| State      | Trigger                              | Expected visual/status                                                                                                                                                                                                                                                              | Enabled actions                                                                               | Disabled actions             | Service state                                                                                       |
| ---------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------- |
| Empty      | First open, or both profiles deleted | The Deterministic and Semantic cards both read "Unavailable", name the missing style on their first metadata line, and offer the same enabled **Choose style**; each routes to its own style page. The setup card lists every unmet item with the page and the control it lands on. | Choose style (Deterministic → Deterministic Style; Semantic → Semantic Style), setup remedies | Run review, Review selection | `activeDeterministicProfile === null`, `activeSemanticProfile === null`, `setup.complete === false` |
| Configured | Both profiles and a provider exist   | Each card names its profile and revision on the first metadata line and its last result on the second; every card has the same two lines, so the cards are equal height and their footers align. No setup card and no page-level pill.                                              | Run review, Review selection, Run consistency check                                           | View review while scanning   | `setup.complete === true`; the header marker strip carries the status                               |

A status word that cannot fit its slot truncates inside the header and carries
the untruncated value as its `title`, so truncation moves the text to hover
rather than removing it. The layout is guarded rather than asserted by eye:
`tests/unit/taskpane/pages/Home.test.tsx` pins both states, and
`tests/unit/taskpane/controlSizing.test.ts` fails on any new pixel floor.

## Deterministic Style profile states

The deterministic editor starts from a saved profile when one exists. A new
profile is a local, unsaved form until the user edits it and saves; that first
save creates the record and makes it active. The saved-profile picker contains
persisted profiles only. If the current form has unsaved edits, switching to a
saved profile or starting another profile asks before discarding them.

| State                  | Trigger                                        | Expected visual/status                                                                                                                | Enabled actions                                     | Disabled actions                | Service state                                                                            |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| No saved profile       | Open Deterministic Style on first run          | Untitled form, no saved option, and a visible note that the profile is not saved                                                      | Edit fields, save after an edit                     | Save until a valid edit         | No active profile record                                                                 |
| Unsaved new profile    | Select New profile                             | Unsaved-state note remains; the new form is not listed as a saved profile                                                             | Edit, save after an edit, return to a saved profile | Save until an edit              | No persistence write until first save                                                    |
| Unsaved edits          | Change a saved or new profile                  | Visible warning says switching or starting over will discard these edits                                                              | Save, reset, confirm a requested transition         | None                            | Dirty state is compared with the last persisted snapshot                                 |
| Discard cancelled      | Cancel profile-switch/new-profile confirmation | The current values and selected profile remain unchanged                                                                              | Continue editing, save                              | Requested transition            | No profile selection or persistence change                                               |
| First save             | Save a valid new profile                       | “Profile saved”; the new record is active and appears in Saved profiles                                                               | Edit draft, publish                                 | None                            | `createProfileRecord` owns the initial persistence write                                 |
| Saved draft            | Edit and save an existing profile              | Save feedback and revision status update; review uses the effective profile                                                           | Continue editing, publish, reset                    | Save when nothing changed       | Edits update the record's draft/revision history                                         |
| Published revision     | Publish draft                                  | New immutable version is created and activated                                                                                        | Edit a new draft, activate older, restore           | Publish when no draft exists    | Review uses the active published version                                                 |
| Restore/activate older | Restore or explicitly activate a prior version | Restore creates a draft; Activate immediately changes the version used by review                                                      | Save/publish restored draft, activate version       | None                            | Restore and activation are separate operations                                           |
| Recall blocked         | The trail row is the current draft             | Recall is disabled and the row states why as visible text — this revision already is the current draft, so there is nothing to recall | Edit or publish the draft; nothing on this row      | Recall on the current draft row | Recall copies a revision into a new draft, so recalling the draft onto itself is a no-op |

## Governance policy states

Governance answers a different question from the style profile: not "which rules
does this house enforce?" but "what may ToneForge change without asking?". Every
protection flag protects by default, and switching a safety-critical one off is a
deliberate, confirmed act rather than a checkbox the reader can misread.

| State                      | Trigger                                        | Expected visual/status                                                                                                        | Enabled actions                     | Disabled actions                 | Service state                                                 |
| -------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------- | ------------------------------------------------------------- |
| Protection default         | The page opens with the policy's defaults      | Each flag shows its label, its reason as visible text, and the safety-critical ones say so in that same sentence              | Uncheck a flag, save after a change | Save until something changes     | `protection` flags persist on the governance profile          |
| Safety-critical turned off | A safety-critical flag is unchecked            | A warning names the flag, says it will be off for every scan, and offers "Yes, turn it off" and "Keep it protected"           | Yes, turn it off; Keep it protected | Save until the choice is settled | The pending choice is held until it is confirmed              |
| Scope row excluded         | A category is excluded from the analysis scope | Its "must be checked" row is disabled and the reason is visible text naming the scope control that turns the category back on | The named scope control             | That mandatory row               | A mandatory scope the same policy excludes is a contradiction |

A disabled row never explains itself through `title`: the reason is rendered as
text the control points at with `aria-describedby` (ADR-0069), because a disabled
control cannot be hovered or focused.

## Semantic Style states

Semantic Style carries the only editable profile in the product, and the only
one a user creates by hand. Three rules shape it:

- **Consent governs sending text, not editing.** Typing a tone into a local
  field sends nothing. The editor is never disabled by missing semantic
  consent — doing so locked out exactly the user who had declined. (ADR-0068)
- **A blank profile is a first-class route in.** Learning needs a sample that
  passes the quality gate, so create-empty is what makes the page reachable for
  a document too short to sample, with no provider involved.
- **Identification is not persistence.** Learning holds a preview in page state;
  importing writes it into a profile draft. Publishing creates an immutable
  version and activates it. A newly imported profile stays inactive until the
  user publishes it.

| State               | Trigger                                        | Expected visual/status                                                                                                                   | Enabled actions                                      | Disabled actions                       | Service state                                                                                                  |
| ------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No semantic profile | No record is active                            | "No semantic profile is active", explaining there is nothing to measure, edit, or match. Create empty profile is offered                 | Create empty profile, learn from a sample or file    | None                                   | `activeSemanticProfileId === null`; the ribbon's semantic button is also off                                   |
| One profile         | A record is active                             | Picker lists it as **Active — {name}**; the editor is populated, provenance is shown when available, and revision controls are available | Edit semantic values, switch, delete, publish draft  | None                                   | `effectiveProfile(record) !== null`                                                                            |
| Draft not active    | A learned style is imported into a new profile | The draft is identified as inactive; Semantic Review continues using the previously active profile.                                      | Edit, publish draft, discard                         | None                                   | Imported record is created with `activate: false`; publishing activates its new immutable version              |
| Several profiles    | More than one record exists                    | Every row names its target in its accessible name, so a screen reader user can tell them apart                                           | Set active, delete, create empty                     | Delete is offered for the last one too | Switching drops any pending proposal — it was made against the previous voice                                  |
| Create empty        | User presses it with no sample available       | A blank record is created and selected immediately, with no model call and no sample quality gate                                        | Edit semantic values, publish draft                  | Nothing once the draft exists          | The `kind` is passed explicitly; no sample or provider is required                                             |
| Sample too thin     | A sample under 100 words                       | A persistent badge carries the word count, the level, and the consequence. Acknowledgement is asked only for the two thin bands          | Learn anyway, once acknowledged                      | Learn style until acknowledged         | Eligibility (40 words) and confidence (100/300/1000) are two axes; only one gates                              |
| Consent absent      | Semantic consent is off                        | The blocker is stated once, above the learn control, with an Open Settings button. The editor below stays usable                         | Create empty profile, edit locally, use the document | Learn style                            | Consent gates the request, not the record                                                                      |
| File refused        | A `.docx`, or a file over 1 MB, is chosen      | The reason is stated beside the picker: a `.docx` is a binary archive, and the size is given                                             | Choose another file, or paste instead                | Nothing — no file was read             | Extension checked first; the MIME type is advisory, and a control-character ratio catches a mis-picked archive |

## Semantic Review states

Semantic Review is the page the ribbon command opens. It sends the selected text
to a provider, so its states are about consent, cost and the host's write
capability rather than about a profile.

| State                   | Trigger                                  | Expected visual/status                                                                               | Enabled actions                                  | Disabled actions                                   | Service state                                                               |
| ----------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------- |
| Nothing read yet        | Arrival, or a read that has not happened | The scope card says nothing has been read, and reading is offered                                    | Use current selection                            | Review selection                                   | A local Word read; consent does not block it                                |
| Nothing selected        | The read found an empty selection        | "Nothing is selected. Select the paragraph you want reviewed."                                       | Use current selection                            | Review selection, Apply revision                   | `hasSelection: false` in the gate                                           |
| No profile              | No active semantic style                 | The blocker names Semantic Style, with a button to it                                                | Use current selection                            | Review selection, Regenerate review                | `hasProfile: false` in the gate                                             |
| Consent or provider off | Either permission is withdrawn           | The blocker states which one, and says it is not covered by the other permissions                    | Open Settings                                    | Review selection, Apply revision                   | Consent and provider reachability, re-derived from a strict boolean on load |
| Selection too long      | Over `MAX_REVIEW_SELECTION_CHARS`        | The cap is stated with the actual size, rather than the selection being silently shortened           | Use current selection, then narrow it in Word    | Review selection                                   | A stated refusal above the cap; a truncated review is not a review          |
| Review in flight        | The provider is being asked              | The button reads "Reviewing…"; nothing else is sent while it runs                                    | Keep original, once a proposal exists            | Review selection, Apply, Regenerate                | Caller cancellation is non-retryable; an internal timeout is retryable      |
| Proposal refused        | The local check protects something       | The hard and soft findings are listed with the values; Apply is disabled and the reason is beside it | Keep original, Regenerate review                 | Apply revision until the warnings are acknowledged | The check runs on this machine, before any write                            |
| Partial selection       | A partial range on a host without `set`  | Apply refuses with the host's cause and its remedy: select the whole paragraph                       | Keep original, regenerate with a whole paragraph | Apply revision on this host                        | `supportsRangedReplacement: false`; the whole-paragraph path still works    |
| Revision applied        | The write succeeded and read back        | "The revision was written as a tracked change. Reject it in Word to undo it."                        | Back to Deterministic Review                     | None                                               | The session outcome is recorded, with no document text and no document id   |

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

| State                   | Trigger                                             | Expected visual/status                                                                                                                                         | Enabled actions                             | Disabled actions                                          | Service state                                                      |
| ----------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| Role unconfigured       | A role has no connection binding                    | Role card explains what Connect OpenRouter enables for that role; no model picker                                                                              | Connect OpenRouter                          | AI actions using that role                                | No binding or connection for the role                              |
| Offline stub model      | A connection's provider is `mock`                   | ModelPicker states the offline stub answers every request itself and has no model to select                                                                    | Deterministic actions                       | Model selection                                           | `provider === "mock"`                                              |
| Connecting              | Connect OpenRouter pressed with a valid URL and key | Connect and Disconnect OpenRouter are disabled while the request runs; the key field is cleared immediately; a failure MessageBar appears above the action     | Retry Connect after failure                 | Connect OpenRouter, Disconnect OpenRouter while in flight | `phase` is `connecting` or `loadingModels`; no raw key retained    |
| Model list unavailable  | Connection exists; catalog is loading or absent     | Manual Model input, "Loading the models…" hint while loading, and a Load/Reload model list button; an unknown connection warns to disconnect and connect again | Load/Reload model list, type a model id     | Refresh model list while loading                          | `ModelPicker` has no usable list for this connection               |
| Connected with list     | Catalog returned and bound to the same connection   | Connected MessageBar names provider and model; searchable Model combobox and Refresh model list are offered                                                    | Select or type a model, Refresh, Disconnect | Connect OpenRouter, key field                             | `ConnectionTestButton`, `ModelPicker`, and a matching catalog      |
| Model list stale        | Catalog past its expiry                             | Warning says the model list is out of date and must be refreshed before choosing; the shell region announces the same sentence                                 | Refresh model list, select a model          | None beyond the stale refresh                             | `resolveCatalogStatus === "stale"`                                 |
| Catalog empty           | Provider returned zero models                       | No model list returned; the manual Model input and Load model list remain available                                                                            | Load model list, type a model id            | Model combobox                                            | Catalog resolved with no options                                   |
| Gateway unreachable     | Transport or non-GatewayError failure               | "Could not reach the provider gateway. Check that the local broker is running."                                                                                | Retry Connect                               | Model list                                                | No connection persisted, or existing connection retained           |
| Gateway error           | GatewayError mapped by `describeGatewayError(kind)` | Stable code-owned sentence for the error kind (never the raw transport message); shown above the action and linked by `aria-describedby`                       | Retry Connect                               | Model list                                                | No connection persisted for a refused key                          |
| Disconnect confirmation | Disconnect OpenRouter pressed                       | Dialog warns the credential cannot be undone without entering the API key again                                                                                | Cancel, Disconnect                          | Connect                                                   | Connection exists                                                  |
| Disconnected            | Disconnect confirmed, or the gateway call failed    | Connect form returns with key field; model picker is withdrawn                                                                                                 | Connect OpenRouter                          | Disconnect, model list                                    | No connection; the local record is cleared even if the call failed |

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

## Review workspace states (Batch 17)

The **Review document** workspace hosts the Style and Substance lenses over one
store. Style runs on this computer and appears immediately; Substance is
optional and joins the same one-card queue when ready. The provider sits above
the no-profile/profile shell conditional, so activating a profile, switching
lenses or leaving and returning keeps the store and the lifted report.

| State                 | Trigger                                     | Expected visual/status                                                                                                     | Enabled actions                                                                                | Disabled actions         | Service state                                                                |
| --------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------- |
| No profile            | Workspace opens with no style profile       | Style checks run profile-free; banner names the missing style profile and offers **Style profile**                         | Style checks, Style profile, Substance Allow/Connect                                           | Fix (report-only)        | Document-only policy; `coverage.skippedRuleGroups` says what needs a profile |
| Style running         | Workspace mounts                            | “Checking the document…” busy text; Run panel still offers Style on this computer                                          | Wait, navigate                                                                                 | Fix                      | `useDocumentOnlyReview` scanning                                             |
| Style error           | Document read fails                         | Error sentence and **Try again**                                                                                           | Try again                                                                                      | Fix                      | Document-only scan failed                                                    |
| Style complete        | Profile-free scan returns                   | Coverage notice for Style, queue counts, **Copy log**, one-card queue; findings appear without waiting for AI              | Acknowledge and skip, Not an issue, Go to, Copy log                                            | Fix when report-only     | `buildStyleItems` + workspace store                                          |
| Substance consent off | Substance consent flag is false             | Inline **Allow** switch and disclosure; no Send and no Substance document read                                             | Allow, Style actions                                                                           | Send                     | Run panel derives from flag + provider + running                             |
| No provider           | Provider is not configured                  | **Connect an AI provider** opens AI providers and features; Style stays usable                                             | Connect, Style actions                                                                         | Send, Substance run      | `isGeneralRoleConfigured` false                                              |
| Substance ready       | Consent on and provider configured          | Destination, size, exclusions and **Send N words and review**; local size read sends nothing                               | Send, Manage in Settings, Style actions                                                        | Run without confirmation | Preflight measured locally only                                              |
| Substance running     | Send pressed                                | Progress phase, percentage and **Cancel review**; Style items remain in the tray                                           | Cancel review, Style actions                                                                   | Send                     | `runConsistencyReview` with session extraction cache                         |
| Substance cancelled   | Cancel pressed mid-run                      | Settled notice says the run was cancelled and partial; no Substance report; Style items untouched                          | Send again, Style actions                                                                      | Substance results        | Abort signal set; report discarded                                           |
| Substance complete    | Run settles                                 | Substance coverage notice; grouped conflict cards join the same tray; decision options and Copy summary                    | Statement A/B, Neither: investigate, Not a conflict, Go to, Acknowledge and skip, Copy summary | —                        | `groupConsistencyIssues` + `buildSubstanceItems`                             |
| Stale                 | Focus finds changed blocks via `diffBlocks` | “N items may have changed” banner with **Re-check**; Re-check re-scans Style and marks open Substance items needs re-check | Re-check, normal decisions                                                                     | —                        | Local automatic re-check; no provider call                                   |

## Tone lens states (Batch 42)

The **Tone** destination runs one review from the shared AI run panel and lists one card per difference.

| State                    | Trigger                        | What the user sees                                                               | Sends                                |
| ------------------------ | ------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------ |
| No provider              | Provider not configured        | **Connect an AI provider**                                                       | Nothing; no document read            |
| Consent off              | Tone flag is false             | Inline **Allow** and the Tone disclosure                                         | Nothing; no document read            |
| Ready                    | Consent and provider           | Quick/Full, sections, passages and requests, **Send N words and review**         | Nothing until Send                   |
| Empty                    | No eligible prose              | Says there is not enough body text                                               | Nothing                              |
| Running                  | Send pressed                   | Stage and count, **Cancel review**                                               | Passages, then candidate differences |
| Cancelled                | Cancel pressed                 | Partial result with a coverage notice                                            | Nothing further                      |
| Partial                  | Sampled, failed or capped      | Coverage notice with plain limitations                                           | —                                    |
| Complete, no differences | Run settles clean              | Overview and "No unexplained differences"                                        | —                                    |
| Results                  | Run settles                    | Overview, section strip, **To look at** and **Minor differences**; one card open | —                                    |
| Error                    | Provider or read failure       | The error sentence; Send again                                                   | —                                    |
| Stale                    | Document hash differs on focus | "The document has changed since this review"                                     | Nothing                              |
| Consent withdrawn        | Revoked anywhere               | Results and cached answers cleared                                               | Nothing                              |

| Writing a replacement | **Write a replacement** | Box holding the selected passage; **Check my wording**; **Apply my replacement** | Nothing |
| Passage moved | Selection no longer holds the passage | "Go to the passage again, then write your replacement." | Nothing |
| Changed fact | Hard preservation failure | The warning sentence; Apply disabled | Nothing |
| Possible change | Soft warning | A tick is required before Apply | Nothing |
| Re-check | **Re-check** pressed | Surviving items keep their status; a count of differences that no longer appear | Changed passages only |

## Style decision cards (Batch 23)

The Style lens adds a **Document style** summary above the queue. Each variant group
row shows the document form, the profile expectation, and one status badge:
**Consistent**, **Mixed**, **Conflicts with profile**, or **No dominant style**.
Non-consistent rows sort first and open their decision card; consistent rows are
read-only context. Group cards render through `ReviewItemCard` and carry the
group's resolution options, preview, manual-edit list, and the standard decisions.

| State                        | Trigger                                                              | Expected visual/status                                                                                                                                              | Enabled actions                                                          | Disabled actions           | Service state                                                                                           |
| ---------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| Style summary                | Style report has variant groups                                      | Rows sorted non-consistent first; each row names the document and profile sides and shows its status badge                                                          | Select a non-consistent row to open its card; Go to an occurrence's card | Selecting a consistent row | `buildStyleSummaryRows` from `deterministic.variantGroups`; no rule IDs outside Details                 |
| Safe one-click               | `single` expectation, exact render, `safeBatchKey`, `mixed`          | **Change N to match your profile** is primary and preselected with **Apply** one press away; toast “Changed N occurrence(s) (tracked). Review in Word's Review tab” | Apply, Preview, standard decisions                                       | None                       | `buildResolution` → `styleResolutionApply` → `applyReviewedPlan`; live `rescan` re-runs affected rules  |
| Safe but tracked editing off | Same group, General Settings toggle is off                           | One confirmation group states Word's undo is not guaranteed and offers **Apply changes** / **Cancel**; reviewed-apply still enforces managed Track Changes          | Apply changes, Cancel                                                    | Apply until confirmed      | `useStyleGroupApply` defers until confirmation; `applyReviewedPlan` refuses when tracked editing is off |
| Decision required            | `profile_conflict`, `no_dominant`, or `mixed` with silent profile    | No option preselected; **Apply** stays disabled with “Choose an option first.” until a choice is selected                                                           | Option choices, Preview changes, standard decisions                      | Apply before a choice      | `preselectedOptionId` returns `undefined`; `resolutionsFor` still supplies previews for every option    |
| Manual occurrences           | Adapter cannot render some occurrences exactly                       | Card lists each manual edit as “before” at its location with the reason; Apply covers only exact findings                                                           | Preview, Apply, standard decisions                                       | —                          | `buildResolution` returns `manual[]`; plan refuses when there are no exact findings                     |
| Exempt occurrences           | Quotations, code, URLs or configured exemptions                      | One summary sentence names the exempt reason and count                                                                                                              | —                                                                        | —                          | `tally.exempt`; no rule IDs outside Details                                                             |
| Applied                      | Reviewed apply verifies                                              | Success toast with changed count; item shows **fixed** only when the group is `consistent` (or gone) after the live re-scan                                         | Further groups, standard decisions                                       | —                          | `useStyleGroupApply` → `rescan`; `groupRecheckStatus`                                                   |
| Apply refused                | Stale, conflict, protected or tracked-editing refusal                | Error toast names the refusal cause; item stays `open` with the refusal note                                                                                        | Try again, standard decisions                                            | —                          | `applyReviewedPlan` refusal or verification error                                                       |
| Profile update available     | Adapter `profilePatch` expresses the dominant form                   | Confirmation states the document will not change; **Update profile** saves a profile revision; success toast; live re-scan updates the group status                 | Further groups, standard decisions                                       | —                          | `useProfileAdoption` → `applyProfileAdoptionPatch` → `updateDraft`/`saveProfileRecord`; `rescan`        |
| Profile update unavailable   | Profile-less, no expressible profile field, or view without callback | **Update your profile** is disabled with “The profile cannot express this preference yet” (no field) or “Updating your profile is not available in this view.”      | Other options                                                            | Update your profile        | `profilePatch` per adapter; exact reasons in `groupSummary.ts` and `styleGroupOptions.ts`               |
| Manual edits / other lenses  | Non-variant Style findings or Substance items                        | Existing one-card queue and decisions unchanged                                                                                                                     | Existing actions                                                         | —                          | `buildStyleItems` dedupes occurrence findings covered by a group card                                   |

## Style variant settings (Batches 19, 27, 29 and 30)

| State                         | Trigger                                                | Expected visual/status                                                                                                                                     | Enabled actions      | Disabled actions        | Service state                                                                                                                               |
| ----------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Spelling internal consistency | Settings editor opens variant controls                 | Toggle “Check spelling consistency across the document” is on from the effective default `true`; turning it off stores `internalConsistency: false`        | Toggle, save profile | —                       | `resolveVariants` default `true`; `writeVariantValue` deletes the field at default                                                          |
| Locale policy                 | Profile locale is set and the toggle is turned on      | Toggle “Use my profile locale for spelling preferences” is off by default and stores only when true; policy applies only for qualifying locales            | Toggle, save profile | —                       | `resolveVariants` default `false`; en-US `-ize`, en-GB/en-AU/en-NZ/en-IE `our/re/yse/ll/ogue`; `-ise` outside en-US and en-CA internal-only |
| Spelling exceptions           | Author enters one exception per line                   | Textarea trims and drops blank lines and caps at 200 entries; clearing the list deletes the field and empty section                                        | Edit, save profile   | Save beyond 200 entries | `writeVariantStringList` sparse write; `configuredExceptions` exempts entries case-insensitively                                            |
| Preferred spelling families   | Author picks a form for any family                     | Nine family dropdowns (Unspecified, First form, Second form); choosing Unspecified deletes that key and the section when empty                             | Choose, save profile | —                       | `writeVariantPreference` sparse write; `profilePatch` adoption writes `variants.spelling.preferred.<family>`                                |
| Citation internal consistency | Settings editor opens variant controls                 | Toggle “Check citation consistency across the document” is on from the effective default `true`; turning it off stores `internalConsistency: false`        | Toggle, save profile | —                       | `resolveVariants` default `true`; `writeVariantValue` deletes the field at default                                                          |
| Citation style preference     | Author picks a citation style or undeclared            | Dropdown “Citation style” offers Undeclared, Author-date (Smith, 2020), Numeric [1] and Footnote; Undeclared stores nothing and deletes the empty section  | Choose, save profile | —                       | `resolveVariants` default `none`; `profilePatch` adoption maps author-date/numeric groups to `variants.citation.style`                      |
| Usage contraction policy      | Settings editor opens variant controls                 | Dropdown “Contractions” offers Unspecified, Allowed and Avoid; choosing Avoid stores `contractions: "avoid"` and Unspecified deletes the field and section | Choose, save profile | —                       | `resolveVariants` default `unspecified`; `allow` is inert; `USAGE_SCANNER` uses the closed contraction list                                 |
| Usage convention heuristics   | Author sets first-person, fragment or passive to Avoid | First-person offers Unspecified, Allowed and Avoid; fragments and passive expose conservative heuristics and report `possible_inconsistency` with caveats  | Choose, save profile | —                       | `language/usageConventions` report-only; fragments use a closed verb list and length limit; passive uses be + closed irregular participles  |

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

## Substance lens (Batch 50)

| State                 | What the author sees                                                            |
| --------------------- | ------------------------------------------------------------------------------- |
| Findings              | Grouped: conflicts to decide, passages that differ, possible conflicts (closed) |
| A card                | Verdict heading, confidence in words, positions with counts, what was checked   |
| Before choosing       | **Write a replacement** is off, with "Choose which statement is correct first." |
| Passage not found     | The reason, shown on the card                                                   |
| Withheld findings     | A plain count of possible conflicts that could not be verified                  |
| Explained differences | "Checked and explained (N)", closed                                             |

## Review document: combined run (Batches 57 and 62)

| State              | What the pane shows                                                                     |
| ------------------ | --------------------------------------------------------------------------------------- |
| No provider        | Style results; **Connect an AI provider**                                               |
| Nothing allowed    | An **Allow** switch per AI engine; no Send button                                       |
| Ready              | Destination, what is excluded, **Send N words and review**; each engine can be unticked |
| Running            | Progress and **Cancel review**                                                          |
| Partial failure    | The failed engine's reason and **Try … again**; other results stay                      |
| Stale              | A note that the document or profile changed during the run                              |
| Grant held         | **Stop AI re-checks**                                                                   |
| First run, on Home | Three tips with **Got it**; not shown again once dismissed                              |
