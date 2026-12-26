/** EN-6: whether an explanatory note can be right together with the sentence it explains. */
import type { ArgumentFinding } from "../contracts/argument";
import type { RelationTask } from "./relations";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { placeOf } from "./sentences";

export function planNoteMeanings({
  notes,
  sentences,
}: ArgumentInput): ArgumentCheckPlan<{ findings: ArgumentFinding[]; notes: number }> {
  const rows = notes.flatMap((note) => {
    const sentence = sentences.find(
      ({ text }) => text.includes(note.sentence.trim()) || note.sentence.includes(text),
    );
    if (sentence === undefined) return [];
    const task: RelationTask = {
      id: `note-${note.kind}-${note.index}`,
      relation: "noteConflict",
      statement: sentence.text,
      options: [note.text],
    };
    return [{ note, sentence, task }];
  });
  return {
    tasks: rows.map(({ task }) => task),
    read: (given) => ({
      notes: rows.filter(({ task }) => given(task.id) !== undefined).length,
      findings: rows.flatMap(({ note, sentence, task }): ArgumentFinding[] => {
        if ((given(task.id) ?? []).length === 0) return [];
        const { kind, index, text } = note;
        return [
          {
            key: findingKey("noteMeaning", sentence.text, text),
            check: "noteMeaning",
            priority: "medium",
            headline: `The ${kind} may not fit the sentence`,
            summary: "The note and the sentence do not seem able to be right together.",
            whyItMatters: "A reader who follows the note will find a different account.",
            places: [
              placeOf(sentence),
              {
                text,
                section: kind === "footnote" ? "Footnote" : "Endnote",
                start: 0,
                end: 0,
                note: { kind, index },
              },
            ],
          },
        ];
      }),
    }),
  };
}
