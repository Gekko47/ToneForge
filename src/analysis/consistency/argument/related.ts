/** Which sentences are likely to concern the same thing. The AI decides whether they do. */
import type { ReportSentence } from "./sentences";

export interface RelatedOptions {
  readonly limit: number;
  /** Words the two must share. */
  readonly atLeast?: number;
}

/** Words said over and over are boilerplate, and no one opinion to be checked. */
export const isRepeated = ({ repeated }: ReportSentence): boolean => repeated === true;

export type FindRelated = (
  target: ReportSentence,
  /** Which sentences may be offered. */
  from: (sentence: ReportSentence) => boolean,
  options: RelatedOptions,
) => ReportSentence[];

/** Works out one fact about a sentence once: each is asked for again and again. */
export function remember<T>(of: (sentence: ReportSentence) => T): (sentence: ReportSentence) => T {
  const known = new Map<string, T>();
  return (sentence) => {
    const kept = known.get(sentence.id);
    if (kept !== undefined) return kept;
    const fresh = of(sentence);
    known.set(sentence.id, fresh);
    return fresh;
  };
}

export function oneOf(sentences: Iterable<ReportSentence>): (sentence: ReportSentence) => boolean {
  const ids = new Set([...sentences].map(({ id }) => id));
  return ({ id }) => ids.has(id);
}

/** A word found in few sentences says more about the subject than a common one. */
export function relatedIn(all: readonly ReportSentence[]): FindRelated {
  const holding = new Map<string, ReportSentence[]>();
  all.forEach((sentence) =>
    sentence.roots.forEach((root) => {
      const own = holding.get(root);
      if (own === undefined) holding.set(root, [sentence]);
      else own.push(sentence);
    }),
  );
  return (target, from, { limit, atLeast = 1 }) => {
    const scores = new Map<ReportSentence, { shared: number; score: number }>();
    target.roots.forEach((root) => {
      const holders = holding.get(root) ?? [];
      const weight = Math.log(1 + all.length / Math.max(1, holders.length));
      holders.forEach((sentence) => {
        const known = scores.get(sentence);
        if (known === undefined) scores.set(sentence, { shared: 1, score: weight });
        else {
          known.shared += 1;
          known.score += weight;
        }
      });
    });
    const found = [...scores]
      .filter(([sentence, { shared }]) => shared >= atLeast && sentence.id !== target.id)
      .sort(([a, x], [b, y]) => y.score - x.score || a.order - b.order);
    const offered: ReportSentence[] = [];
    // The same words take one place. Copies score alike, so the earliest comes first.
    const words = new Set<string>();
    const offer = (sentence: ReportSentence): void => {
      if (words.has(sentence.inContext) || !from(sentence)) return;
      words.add(sentence.inContext);
      offered.push(sentence);
    };
    for (const [sentence] of found) {
      if (offered.length === limit) return offered;
      offer(sentence);
    }
    if (atLeast > 0) return offered;
    // Nothing in common need not mean nothing to do with it, so the rest fill the space left.
    for (const sentence of all) {
      if (offered.length === limit) break;
      if (sentence.id !== target.id && !scores.has(sentence)) offer(sentence);
    }
    return offered;
  };
}

/** The share of the shorter sentence's words that are also in the other. */
export function overlap(a: ReportSentence, b: ReportSentence): number {
  const smaller = Math.min(a.roots.size, b.roots.size);
  if (smaller === 0) return 0;
  return [...a.roots].filter((root) => b.roots.has(root)).length / smaller;
}
