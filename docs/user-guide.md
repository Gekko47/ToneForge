# ToneForge user guide

ToneForge reviews the Word document you have open. It points out what deserves a second look and explains why.
You decide what to change. Nothing changes in your document until you preview it and apply it.

This guide describes the add-in as built. It has not yet been verified in a live Word host or against a live AI
model, so treat behaviour in your copy of Word as unconfirmed.

## Review a document

1. Open the task pane and press **Review document**.
2. **Style** runs at once, on your computer. It needs no setup. With a style profile it also checks your house
   style and the conventions the document mixes. It also follows the numbers Word shows: one skipped, repeated or
   restarted, one typed among automatic ones, and a reference to a paragraph that does not exist. Repair
   numbering in Word, because changing one list can renumber the report. If your version of Word cannot give the
   numbers, _What was checked_ says so.
3. To add **Tone** (how it sounds) or **Substance** (what it says), connect an AI provider, press **Allow** for
   each one, then press **Send N words and review**. The panel shows where the text goes first. You can untick an
   engine to leave it out.
4. Work through the list. **All**, **Style**, **Tone** and **Substance** are tabs over the same findings, with
   _Fix first_ above _Worth a look_. Press a finding to open it; **Back** or **Esc** returns you to the list.
5. Decide. After each decision the next finding opens, and the line at the bottom says what happened.
   - **Style:** press the button that names the change. Where an exact, safe change exists, the same button is
     on the list row. Where two forms are in use, choose one first.
   - **Tone:** press **Fix it myself** and edit the passage, then **Re-check**; or **Write a replacement**. A
     suggested rewrite is offered only inside that view, and only when you ask.
   - **Substance:** say which statement is right. Where the value can be changed exactly, you see the result and
     make the change; otherwise fix it yourself or write a replacement.
   - **Acknowledge and skip** and **Not an issue** leave the document alone. **Undo** reverses the last one, and
     the **Skipped** view has **Reopen**.
6. Changes are made as tracked changes. With tracked editing off, ToneForge offers to turn it on and does not
   offer the change.
7. After you edit, Style is checked again by itself. A note above the list says when Tone or Substance items
   may have changed; **Re-check** looks again. Re-checks that
   need the AI send only the changed text, and only after you have pressed Send once; **Stop AI re-checks** ends
   that.

**Copy review log**, in the _Open_ menu, copies what you decided. Decisions are kept while the task pane stays
open and are not saved with the document.

**Review selection** shows one suggested revision for the text you selected. **Changes** marks what differs and
**Final** lets you edit it; your wording is checked the same way before **Apply revision**.

An item on one engine may carry a link such as **Also flagged by Substance**. It points at another finding on the
same sentence; neither replaces the other.

## What it does not do

- **Advice only.** A finding is a question for you, not a verdict. There is no score, pass mark or certification.
- **No external fact checking.** Substance compares the document with itself. It cannot tell you that a statement
  is true.
- **No automatic rewriting.**
- **It does not read footnotes unless you ask.** In **Governance**, turn on **Check footnotes against the text**. It
  needs a Style profile. Each footnote and endnote is then compared with the sentence that holds its mark: sums,
  sources, references, quotations and pointers to other notes. This happens on your computer. Notes are never
  changed and never sent. Whether an explanation means the same as the text is not checked. After editing only a
  note, press **Review document** again. _What was checked_ says how many notes matched, differed or could not be
  compared.
- **It may not read everything.** Headers, footers, notes and comments are not sent to a provider. Large documents
  may be sampled by Tone, and each panel says what was and was not examined.
- **It can be wrong** and can miss things. How often has not yet been measured on real documents.

## Privacy

Style stays on your computer. Tone and Substance send the exact text of the reviewed passages to the provider you
choose, only after you allow that feature and press Send. ToneForge does not store your document text or the
provider's answers. What the provider keeps is governed by its own terms. You can withdraw each permission in
**AI providers and features**. See [privacy and security](privacy-security.md).
