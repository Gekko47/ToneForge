/** The words and order every list row and sheet uses (findings UX §5.2, §5.7). */
import type { Confidence, ReviewItem, ReviewPriority } from "./reviewItem";
import type { EngineId } from "./statuses";

export const PRIORITY_WORDS: Readonly<Record<ReviewPriority, string>> = {
  high: "Fix first",
  medium: "Worth a look",
  low: "Minor",
  info: "Minor",
};

/** Only doubt is worth a word; a badge reading "Clear" also looked like a button. */
export const CONFIDENCE_WORDS: Readonly<Record<Confidence, string | null>> = {
  high: null,
  moderate: "Likely",
  low: "Possible",
};

export function confidenceWords(item: ReviewItem): string | null {
  if (item.confidenceLabel !== undefined) return item.confidenceLabel;
  return item.confidence === undefined ? null : CONFIDENCE_WORDS[item.confidence];
}

/** Within a priority group: Substance, Tone, Style, then document position. */
const ENGINE_ORDER: Readonly<Record<EngineId, number>> = { substance: 0, tone: 1, style: 2 };

export function isMinor(item: ReviewItem): boolean {
  return item.priority === "low" || item.priority === "info";
}

function positionOf(item: ReviewItem): number {
  return item.passages[0]?.locator.startOffset ?? Number.MAX_SAFE_INTEGER;
}

const PRIORITY_ORDER: Readonly<Record<ReviewPriority, number>> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 2,
};

/** Priority, then lens, then document position. Nothing is scored across lenses. */
export function orderItems(items: readonly ReviewItem[]): ReviewItem[] {
  return [...items].sort(
    (left, right) =>
      PRIORITY_ORDER[left.priority] - PRIORITY_ORDER[right.priority] ||
      ENGINE_ORDER[left.engine] - ENGINE_ORDER[right.engine] ||
      positionOf(left) - positionOf(right),
  );
}

/** Document words as people see them: Word gives a footnote mark as a control character. */
export const readable = (text: string): string => text.replace(/(?!\s)\p{Cc}/gu, "");

export function locationOf(item: ReviewItem): string {
  if (item.location !== undefined) return readable(item.location);
  const labels = [...new Set(item.passages.map((passage) => passage.label))];
  return labels.length === 0 ? "Whole document" : labels.slice(0, 2).join(" and ");
}
