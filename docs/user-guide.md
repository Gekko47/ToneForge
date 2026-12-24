# ToneForge user guide

ToneForge reviews the Word document you have open. It points out what deserves a second look and explains why.
You decide what to change. Nothing changes in your document until you preview it and apply it.

This guide describes the add-in as built. It has not yet been verified in a live Word host or against a live AI
model, so treat behaviour in your copy of Word as unconfirmed.

## Review a document

1. Open the task pane and press **Review document**.
2. **Style** runs at once, on your computer. It needs no setup. With a style profile it also checks your house
   style and the conventions the document mixes.
3. To add **Tone** (how it sounds) or **Substance** (what it says), connect an AI provider, press **Allow** for
   each one, then press **Send N words and review**. The panel shows where the text goes first. You can untick an
   engine to leave it out.
4. Work through the list. Each item shows the passages side by side and why it matters.
5. Fix, keep or dismiss each item:
   - **Style:** apply the suggested correction after previewing it, skip it, or update your profile.
   - **Tone:** edit the passage yourself, write a replacement, or, if you allow it, ask for a suggested rewrite.
   - **Substance:** say which statement is right. Where a value can be changed exactly, preview the change and
     apply it.
6. After you edit, items that may have changed are marked. **Re-check** looks again. Re-checks that need the AI
   send only the changed text, and only after you have pressed Send once; **Stop AI re-checks** ends that.

**Copy log** copies what you decided. Decisions are kept while the task pane stays open and are not saved with
the document.

An item on one engine may carry a link such as **Also flagged by Substance**. It points at another finding on the
same sentence; neither replaces the other.

## What it does not do

- **Advice only.** A finding is a question for you, not a verdict. There is no score, pass mark or certification.
- **No external fact checking.** Substance compares the document with itself. It cannot tell you that a statement
  is true.
- **No automatic rewriting.**
- **It may not read everything.** Headers, footers, notes and comments are not sent to a provider. Large documents
  may be sampled by Tone, and each panel says what was and was not examined.
- **It can be wrong** and can miss things. How often has not yet been measured on real documents.

## Privacy

Style stays on your computer. Tone and Substance send the exact text of the reviewed passages to the provider you
choose, only after you allow that feature and press Send. ToneForge does not store your document text or the
provider's answers. What the provider keeps is governed by its own terms. You can withdraw each permission in
**AI providers and features**. See [privacy and security](privacy-security.md).
