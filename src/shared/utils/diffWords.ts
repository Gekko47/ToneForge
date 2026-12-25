/** Word-level difference between two texts. Pure; no dependencies. */
export interface WordChange {
  readonly kind: "same" | "added" | "removed";
  readonly text: string;
}

/** Past this many words a side the two texts are shown whole instead. */
export const MAX_DIFF_WORDS = 600;

function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => word.length > 0);
}

/** `null` when either side is too long to compare word by word. */
export function diffWords(before: string, after: string): WordChange[] | null {
  const left = words(before);
  const right = words(after);
  if (left.length > MAX_DIFF_WORDS || right.length > MAX_DIFF_WORDS) return null;
  // Longest common subsequence, filled from the end so the walk reads forwards.
  const width = right.length + 1;
  const table = new Uint16Array((left.length + 1) * width);
  const at = (i: number, j: number): number => table[i * width + j] ?? 0;
  [...left.keys()].reverse().forEach((i) => {
    [...right.keys()].reverse().forEach((j) => {
      table[i * width + j] =
        left[i] === right[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    });
  });

  const changes: WordChange[] = [];
  const push = (kind: WordChange["kind"], text: string): void => {
    const last = changes[changes.length - 1];
    if (last?.kind === kind) {
      changes[changes.length - 1] = { kind, text: `${last.text} ${text}` };
    } else changes.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const from = left[i];
    const to = right[j];
    if (from !== undefined && from === to) {
      push("same", from);
      i += 1;
      j += 1;
    } else if (from !== undefined && (to === undefined || at(i + 1, j) >= at(i, j + 1))) {
      push("removed", from);
      i += 1;
    } else if (to !== undefined) {
      push("added", to);
      j += 1;
    }
  }
  return changes;
}
