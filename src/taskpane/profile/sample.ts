/** Reading a sample of someone's writing, from the document or a plain-text file. */
import { captureFromText, type CapturedSample } from "../../style/sampleCapture";
import {
  captureFromFileText,
  validateImportedText,
  validateTextFile,
} from "../../style/textFileImport";
import { getDocumentSnapshot, getSelectionText } from "../../word/documentReader";

export type SampleResult =
  | { readonly ok: true; readonly sample: CapturedSample }
  | { readonly ok: false; readonly reason: string };

function because(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The open document. With `selectionFirst`, only what is selected, when something
 * is: a sample that is sent should be no longer than the author chose.
 */
export async function sampleFromDocument(selectionFirst: boolean): Promise<SampleResult> {
  try {
    const [snapshot, selection] = await Promise.all([
      getDocumentSnapshot(),
      selectionFirst ? getSelectionText() : Promise.resolve(""),
    ]);
    const selected = selection.trim();
    const sample =
      selected === ""
        ? captureFromText(snapshot.analysisText ?? snapshot.text, { source: "word_document" })
        : captureFromText(selected, { source: "word_selection" });
    return { ok: true, sample: { ...sample, documentId: snapshot.id } };
  } catch (error: unknown) {
    return { ok: false, reason: `The document could not be read: ${because(error)}` };
  }
}

export async function sampleFromFile(file: File): Promise<SampleResult> {
  const allowed = validateTextFile({ name: file.name, size: file.size, type: file.type });
  if (!allowed.ok) return { ok: false, reason: allowed.rejection.sentence };
  try {
    const text = await file.text();
    const content = validateImportedText(text);
    return content.ok
      ? { ok: true, sample: captureFromFileText(text, allowed.name) }
      : { ok: false, reason: content.rejection.sentence };
  } catch (error: unknown) {
    // A locked file or a withdrawn permission shows only here.
    return { ok: false, reason: `The file could not be read: ${because(error)}` };
  }
}

export function sampleFromPaste(text: string): SampleResult {
  return { ok: true, sample: captureFromText(text.trim(), { source: "pasted_text" }) };
}
