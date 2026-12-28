/** The ways to give a sample: this document, pasted text or a plain-text file. */
import React from "react";
import { Button, Field, Textarea } from "@fluentui/react-components";
import type { CapturedSample } from "../../style/sampleCapture";
import { MAX_TEXT_FILE_BYTES, TEXT_FILE_EXTENSION } from "../../style/textFileImport";
import { Notice } from "../components/common/Notice";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { sampleFromDocument, sampleFromFile, sampleFromPaste, type SampleResult } from "./sample";

export interface SampleChooserProps {
  onSample: (sample: CapturedSample) => void;
  busy?: boolean;
  /** Offer the open document, and whether a selection in it is used instead. */
  document?: "whole" | "selection-first" | null;
}

export function SampleChooser({
  onSample,
  busy = false,
  document: source = null,
}: SampleChooserProps): React.ReactNode {
  const shared = useSheetStyles();
  const [pasted, setPasted] = React.useState("");
  const [refusal, setRefusal] = React.useState<string | null>(null);

  function offer(result: SampleResult): void {
    setRefusal(result.ok ? null : result.reason);
    if (result.ok) onSample(result.sample);
  }

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    // Cleared so that choosing the same file again still counts as a choice.
    event.target.value = "";
    if (file !== undefined) offer(await sampleFromFile(file));
  }

  return (
    <div className={shared.stack}>
      {source === null ? null : (
        <div>
          <Button
            disabled={busy}
            onClick={() => void sampleFromDocument(source === "selection-first").then(offer)}
          >
            {source === "whole" ? "Use this document" : "Use the selection or document"}
          </Button>
        </div>
      )}
      <Field label="Paste some of your writing">
        <Textarea rows={5} value={pasted} onChange={(_event, data) => setPasted(data.value)} />
      </Field>
      <div>
        <Button
          disabled={busy || pasted.trim() === ""}
          onClick={() => offer(sampleFromPaste(pasted))}
        >
          Use this text
        </Button>
      </div>
      <div>
        <label htmlFor="tf-learn-file">
          {`Or choose a .txt file, up to ${Math.round(MAX_TEXT_FILE_BYTES / 1024)} KB`}
        </label>
        {/* Fluent v9 has no file picker; taskpane.css styles the native one. */}
        <input
          id="tf-learn-file"
          type="file"
          accept={TEXT_FILE_EXTENSION}
          disabled={busy}
          onChange={(event) => void chooseFile(event)}
        />
      </div>
      {refusal === null ? null : (
        <Notice intent="error" role="alert">
          {refusal}
        </Notice>
      )}
    </div>
  );
}
