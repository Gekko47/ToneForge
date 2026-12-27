import React from "react";
import { Button, Field, Input } from "@fluentui/react-components";
import { SheetFrame } from "../workspace/components/ReviewSheet";

export interface RenameProfileProps {
  name: string;
  /** Names of the other profiles. */
  taken: readonly string[];
  onBack: () => void;
  onRename: (name: string) => void;
}

export function RenameProfile({
  name,
  taken,
  onBack,
  onRename,
}: RenameProfileProps): React.ReactNode {
  const [value, setValue] = React.useState(name);
  const [problem, setProblem] = React.useState<string | null>(null);

  function submit(event: React.FormEvent): void {
    event.preventDefault();
    const next = value.trim();
    if (next === "") setProblem("Enter a name.");
    else if (taken.includes(next)) setProblem("Another profile has this name.");
    else onRename(next);
  }

  return (
    <SheetFrame title="Rename profile" backLabel="Profile" onBack={onBack} focusKey="rename">
      <form onSubmit={submit}>
        <Field label="Name" {...(problem === null ? {} : { validationMessage: problem })}>
          <Input
            value={value}
            onChange={(_event, data) => {
              setValue(data.value);
              setProblem(null);
            }}
          />
        </Field>
        <div className="tf-actions">
          <Button appearance="primary" type="submit">
            Rename
          </Button>
        </div>
      </form>
    </SheetFrame>
  );
}
