# ToneForge user guide

ToneForge reviews the Word document you have open. It points out what deserves a second look and explains why.
You decide what to change. Nothing changes in your document until you preview it and apply it.

This guide describes the add-in as built. It has not yet been verified in a live Word host or against a live AI
model, so treat behaviour in your copy of Word as unconfirmed.

## Find your way

| Place           | What it is for                                                               |
| --------------- | ---------------------------------------------------------------------------- |
| **Full review** | Every finding in the document. Its tabs show one engine at a time            |
| **Selection**   | One suggested revision of the text you selected                              |
| **Profile**     | What your documents are checked against: **Style**, **Tone**, **Protection** |
| **Settings**    | **AI** connection and permissions, **General** choices, and **Help**         |

The menu lists all four, and the first three are also on Word's ribbon. The name at the top right is the profile in use;
press it to open it. Choosing or deleting a profile covers its style, tone and protection together.

A **red** bar marks what to fix first and an **amber** bar what is worth a look. In a quoted passage, the words that differ
are highlighted and bold.

## Review a document

1. Open the task pane. It opens on **Full review**.
2. **Style** runs at once, on your computer. It needs no setup. With a style profile it also checks your house
   style and the conventions the document mixes. It also follows the numbers Word shows: one skipped, repeated or
   restarted, one typed among automatic ones, and a reference to a paragraph that does not exist. Repair
   numbering in Word, because changing one list can renumber the report. If your version of Word cannot give the
   numbers, _What was checked_ says so.

   It also points out notes left in the text ("[TBC]", a doubled word), an abbreviation used before it is spelled
   out, a company or source written in more than one way, and a document cited but missing from your list, or listed
   but never cited. Dates and sums are worked out again on your computer and listed under **Substance**: a date that
   does not exist or falls on another weekday, a total, percentage or table that does not add up. ToneForge gives its
   working and never says which figure is right.
   Part of **Tone** also runs on your computer. It asks about loaded words, an opinion worded as fact or placed in a
   factual section, legal conclusions, uneven words for the parties, uneven certainty, and a sudden change between
   paragraphs. Quotations and what a party is reported to say are left out. Each is a question for you.

3. To add the rest of **Tone** (how it sounds) or **Substance** (what it says), connect an AI provider, press **Allow** for
   each one, then press **Send N words and review**. The panel shows where the text goes first. You can untick an
   engine to leave it out.
4. Work through the list. **All**, **Style**, **Tone** and **Substance** are tabs over the same findings, with
   _Fix first_ above _Worth a look_. Press a finding to open it; **Back** or **Esc** returns you to the list.
5. Decide. After each decision the next finding opens, and the line at the bottom says what happened.
   - **Style:** press the button that names the change. Where an exact, safe change exists, the same button is
     on the list row. Where two forms are in use, choose one first.
   - **Tone:** for a finding marked _Found on this computer_, press **Go to** and edit it in Word. For the rest, press
     **Fix it myself** and edit the passage, then **Re-check**; or **Write a replacement**. A
     suggested rewrite is offered only inside that view, and only when you ask.
   - **Substance:** say which statement is right. Where the value can be changed exactly, you see the result and
     make the change; otherwise fix it yourself or write a replacement.
   - **Substance, how the report holds together:** it also lists a question you were asked with no answer found, an
     opinion with no reason found, an opinion held more firmly in the summary than in the body, an assumption that
     changes or that nothing rests on, a statement denied elsewhere, a delay analysis whose windows, programme or method
     do not agree, and a disputed fact with no opinion on one account. Press **Go to** and edit in Word. AI can misread
     a sentence, so press **It is answered** or **Not an issue** when it has.
   - **Acknowledge and skip** and **Not an issue** leave the document alone. **Undo** reverses the last one, and
     the **Skipped** view has **Reopen**.
6. Changes are made as tracked changes. One **Undo** in Word takes back one place. **Take back**, shown
   after a group is changed, takes back the whole group. Once other tracked changes have been made it changes nothing; use
   **Reject** on Word's **Review** tab instead. With tracked editing off, ToneForge offers to turn it on and does not
   offer the change.
7. After you edit, Style is checked again by itself. A note above the list says when Tone or Substance items
   may have changed; **Re-check** looks again. Re-checks that
   need the AI send only the changed text, and only after you have pressed Send once; **Stop AI re-checks** ends
   that.

To start a house style, open **Profile** and choose one:

- **Learn from this document** or **Learn from a sample.** ToneForge finds the conventions you use, on your computer.
  Untick any you do not want. Where you use two forms, it says so and sets nothing.
- **UK expert report.** Common choices for a report used in legal proceedings. It does not show that a report meets any
  court's rules.
- **Standard settings.** A plain start.

Each setting is a row that shows its value. Press one to change it. Your changes are kept as you work, but reviews ignore
them until you press **Use now**. **Undo** drops them.

One profile holds your **Style**, **Tone** and **Protection**. The menu beside its name has **New profile**, **Rename**,
**Copy**, **History** and **Delete**. In **History**, **Go back to this version** uses an earlier one at once. Protection has a
**History** of its own, on its tab, so going back on Style never changes what is protected.

After learning a style, anything your sample did not show says **Not set** and is not checked. Choose a value to set it.

On the **Tone** tab, **Learn from a sample** sends your sample to your AI provider, and needs your permission first.

To insist on one form of a hyphenated word, add it to your preferred terms. If you had separate Style and Tone profiles,
the two in use have been joined under the name of the style. Your other profiles are in the list.

To adjust the Tone checks on your computer, open **Profile**, **Tone** and then **Expert reports**. You can allow a word,
choose which sections should hold no opinion, and say that your instructions ask for legal conclusions. **Words to avoid
for tone** adds your own.

**What each section is for**, below the Tone findings, shows the purpose ToneForge gave each section. Change one that is
wrong, and Tone is checked again with your choice. It lasts until you close the document.

After Substance has run, **Questions and answers** below the list shows each question you were asked and where it is
answered. Correct it with **It is answered**, **Not answered** or **Not a question**. **Assumptions** shows each one,
whether you were instructed to make it, and where it is relied on. Corrections last until you close the document.

**Report requirements**, below the list, shows whether your report has what the rules ask for. Tick the rules that apply:
Practice Direction 35, the CIArb Protocol or the IBA Rules. Each item is _Found_, with the passage, or _Not found_, with the
rule. It runs on your computer and knows only the usual ways of saying these things, so look yourself and press **It is
there** where it is. For a statement of truth or a declaration it shows any wording that is missing. It does not show that
a report meets the rules.

**Compare with an earlier report** asks you for a Word file: your earlier report, or a joint statement. It lists changed
figures, dates and conclusions, with both passages, and asks whether your report explains each one. The file is read on your
computer, never saved, and dropped when you press **Remove** or close the pane. Some opinions change in words that the
computer cannot compare. With a decision model connected, you can allow ToneForge to send only those opinions, from both
reports, and press **Send**. Nothing from the earlier file is sent otherwise.

**Copy review log**, in the _Open_ menu, copies what you decided. Decisions are kept until you close the
document, even if you close the pane, and are not saved with it.

**Selection** shows one suggested revision for the text you selected. **Changes** marks what differs and
**Final** lets you edit it; your wording is checked the same way before **Apply revision**.

An item on one engine may carry a link such as **Also flagged by Substance**. It points at another finding on the
same sentence; neither replaces the other.

## What it does not do

- **Advice only.** A finding is a question for you, not a verdict. There is no score, pass mark or certification.
- **No external fact checking.** Substance compares the document with itself. It cannot tell you that a statement
  is true.
- **No automatic rewriting.**
- **It does not read footnotes unless you ask.** Turn on **Check footnotes against the text** in **What was checked**, or in
  **Profile**, **Protection**. It needs a profile with a style. Each footnote and endnote is then compared with the sentence that holds its mark: sums,
  sources, references, quotations and pointers to other notes. This happens on your computer. Notes are never
  changed. Whether an explanation can be right together with its sentence needs AI. If you have also allowed
  **Substance**, those explanatory notes are sent with the text, and the line beside **Send** says how many. After
  editing only a note, press **Review again**. _What was checked_ says how many notes matched, differed or could not be
  compared.
- **It may not read everything.** Headers, footers and comments are not sent to a provider, nor are notes
  except as described above. Large documents
  may be sampled by Tone, and each panel says what was and was not examined.
- **It can be wrong** and can miss things. How often has not yet been measured on real documents.

## Privacy

Style, Substance's check of dates and sums, and the Tone findings marked _Found on this computer_ stay on your computer.
The rest of Tone and Substance send the exact text of the reviewed passages to the provider you
choose, only after you allow that feature and press Send. You are asked the first time you use each one. ToneForge does not store your document text or the
provider's answers. What the provider keeps is governed by its own terms. In **Settings**, **AI**, you can connect OpenRouter,
OpenAI or Claude with your own key, which ToneForge does not save. Some checks need a decision model, which only
OpenRouter offers. With OpenRouter, many companies may run
the same model. To let only one of them receive your text, choose it under **Provider for this model** in **Settings**,
**AI**. You can withdraw each permission in
**Settings**, **AI**. See [privacy and security](privacy-security.md). If you add a second model, it receives text
too. The line beside **Send** names each one.
