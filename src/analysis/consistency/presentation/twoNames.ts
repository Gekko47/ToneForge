/** The two names two statements give one thing, where the text itself shows both (ST-3). */
import type { DecisionSubject } from "../contracts";

const wordsOf = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** The longest of the names that this statement uses, as it is written there. */
function nameIn(text: string, names: readonly string[]): string | null {
  const found = names
    .filter((name) => wordsOf(text).includes(wordsOf(name)))
    .sort((left, right) => right.length - left.length)[0];
  if (found === undefined) return null;
  const at = text.toLowerCase().indexOf(found.toLowerCase());
  return at < 0 ? null : text.slice(at, at + found.length);
}

export function twoNames(
  subject: DecisionSubject,
  left: string,
  right: string,
): [string, string] | null {
  if (subject.kind !== "entity") return null;
  const names = [subject.name, ...subject.aliases].map((name) =>
    name.trim().replace(/^the\s+/iu, ""),
  );
  const first = nameIn(left, names);
  const second = nameIn(right, names);
  if (first === null || second === null) return null;
  // "Harbour Works" inside "Harbour Works Limited" is the short name, not another one, and
  // changing one to the other everywhere would write the longer name twice.
  const inside =
    wordsOf(first).includes(wordsOf(second)) || wordsOf(second).includes(wordsOf(first));
  return inside ? null : [first, second];
}
