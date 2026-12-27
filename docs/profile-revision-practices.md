# Profile revision practices — a comparison, and what ToneForge should adopt

**Status: superseded in part by ADR-0195.** The page now keeps a draft by itself, and its words are _Use now_, _Undo_ and
_Go back to this version_. One visit's edits share one revision, which answers the objection to autosave below. The label
and the `expectedRevision` guard are still not built. The rest describes the pages as they were.

**It was written as a proposal.** It is the written
review that Phase 8 of
[`plans/taskpane-modern-ux-refactor-plan.md`](../plans/taskpane-modern-ux-refactor-plan.md)
gates itself on. The schema change it proposes — a `label` on a published
version, an autosave policy, and an `expectedRevision` guard — is deliberately
not made, because changing a persisted shape is a decision to accept, not a
decision to take while refactoring a layout.

## What ToneForge already has

One `ProfileRecord` per profile (`src/core/domain/ProfileRecord.ts`):

| Concept        | Today                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------- |
| Editable state | exactly one `draft`, which carries its own revision number                                |
| Saved state    | `published[]`, immutable, each with a revision number and a timestamp                     |
| Active state   | `activePublishedRevision`, so activating an older version is a pointer move               |
| History        | `revisions[]`, an append-only audit capped at the newest 20 plus every published revision |
| Discard        | `Discard draft`                                                                           |
| Restore        | `Recall`, which copies a revision **into the draft** — nothing is published by restoring  |
| Compare        | first-published against latest-published, side by side                                    |
| Save           | explicit `Save draft`; every save moves the draft to the next revision                    |
| Conflict       | none guarded; the last writer wins                                                        |

Both style pages use this record — the deterministic page and the semantic page
share the model, the storage and the words. That much is already unified.

## How the products this is measured against behave

These are the widely documented behaviours of each product's version model, not
measurements taken in this repository. Where a product's behaviour is
plan-dependent (a personal account versus a workspace), the row says so.

|                 | Draft                          | Autosave                                                   | Named versions                                                       | Restore                    | Compare                                           | Conflict                                                                   |
| --------------- | ------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| **Word**        | the open document is the draft | on by default for cloud files, with an explicit off switch | no user-facing names; versions are timestamped and author-attributed | yes, from Version History  | yes, Compare Documents, a separate review surface | a second writer is warned, and the losing save is offered as a copy        |
| **Google Docs** | the open document is the draft | continuous, no save action at all                          | yes — "Name this version"                                            | yes, from Version history  | changes only, inline, not a two-column diff       | simultaneous edits merge; an offline conflicting edit is offered as a copy |
| **Figma**       | the open file is the draft     | continuous                                                 | yes — named versions, explicit                                       | yes, from the version list | no diff                                           | none to resolve: one file, one live state, branches for divergence         |
| **Notion**      | the open page is the draft     | continuous                                                 | no (page history is timestamped)                                     | yes, from Page history     | no diff                                           | last write wins                                                            |

Two patterns are consistent: every product treats **the open document as the
draft** and saves it continuously, and every product that offers named versions
makes naming an **explicit act on top of** a timestamped history rather than a
replacement for it.

## What ToneForge should adopt, and what it should refuse

**Adopt: an optional `label` on a published version.** Naming a version is the
one practice every product converges on, it is optional by nature, and the
record already has the array to hold it. A label is metadata on an immutable
entry, so it changes no behaviour that reads a revision number.

**Adopt: an `expectedRevision` guard on every draft write.** The record has no
conflict guard today. The in-memory copy is refreshed from the store before each
render, but two panes — two Word documents, one roaming-storage area — can
interleave, and the loser silently overwrites. The guard is a compare-and-set:
the write carries the revision it was built from, and a mismatch is refused with
a visible remedy rather than a lost edit. This is the same shape as the
`ChangePlan` citing the revision it was built from, which the domain already
does for applying changes.

**Refuse: autosave.** The three products that autosave share one property
ToneForge does not have: the document _is_ the draft, so there is nothing to
autosave _to_. ToneForge's draft is a separate record written through an
explicit action, and every write appends an audit revision. A timer would:

- fill `revisions[]` with entries the user never asked for, which is precisely
  the audit trail they read to find the change they _did_ ask for;
- make `Discard draft` ambiguous — discard to what, if a write landed 200 ms ago;
- add a second, unexplained write path beside `Save draft`, which is the class of
  defect ADR-0126 exists to prevent (one owner per behaviour).

**Refuse: a general compare surface.** The existing first-versus-latest diff
answers the question users actually ask ("did my publish change the voice?").
A free-form two-version picker is a new page with its own state, and no product
in the table above exposes one.

## Open questions that belong to acceptance, not to this document

1. Is a label editable after publishing, or set once? Immutability argues for
   set-once; usability argues for editable, with the label stored outside the
   immutable snapshot.
2. Should the stale-write refusal be a retry ("load the newer draft and reapply
   your changes") or a stop ("reload and make your change again")? A retry
   silently merges nothing, so the honest answer is likely a stop with the newer
   revision named.
3. Does autosave become acceptable if it writes to a _separate_ scratch field
   that the audit trail ignores? That would answer the first objection above and
   none of the other two.

## What this document is not

- It is not a claim that ToneForge's current model is wrong. Explicit save with
  a visible revision number is a defensible choice for a tool that writes
  tracked changes into someone's document.
- It is not evidence that the products above behave as described _in the
  version a reader happens to have_. Treat the table as the shape of the
  practice, not a specification.
- It is not an approval. The schema change waits for a person to accept this
  review, and until then the persisted shape is unchanged.
