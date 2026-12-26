/** One list, one entry per line, saved when the field is left. */
import React from "react";
import { Field, Textarea } from "@fluentui/react-components";

export function LinesField(props: {
  id: string;
  label: string;
  rows: number;
  maxLength?: number;
  value: readonly string[];
  limit: number;
  onChange: (next: string[]) => void;
}): React.ReactNode {
  const joined = props.value.join("\n");
  const [draft, setDraft] = React.useState(joined);
  React.useEffect(() => setDraft(joined), [joined]);
  const commit = (): void => {
    const lines = draft
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, props.limit);
    if (lines.join("\n") === joined) return;
    props.onChange(lines);
  };
  return (
    <Field label={props.label}>
      <Textarea
        id={props.id}
        rows={props.rows}
        maxLength={props.maxLength}
        value={draft}
        onChange={(_event, data) => setDraft(data.value)}
        onBlur={commit}
      />
    </Field>
  );
}
