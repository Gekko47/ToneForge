/** Turn a span into a quoted passage, with its section and marked words. */
import type { Place, PlacedPassage } from "../place";
import type { ReviewPassage } from "../reviewItem";

const MAX_EXCERPT = 240;

export interface SpanInput {
  readonly role: ReviewPassage["role"];
  readonly text: string;
  /** The document words the span holds, when `text` describes them instead. */
  readonly quoted?: string | undefined;
  readonly nodeId?: string | undefined;
  readonly start?: number | undefined;
  readonly end?: number | undefined;
  readonly fallbackLabel: string;
  readonly place?: Place | undefined;
}

export function spanPassage(input: SpanInput): ReviewPassage {
  const { start, end, nodeId } = input;
  const found = start === undefined || end === undefined ? null : input.place?.(nodeId, start, end);
  // A structure read before an edit can point at other words; never quote those.
  const placed =
    found !== null &&
    found !== undefined &&
    agrees(found, input.quoted?.length ? input.quoted : input.text)
      ? found
      : null;
  const label = placed?.section ?? input.fallbackLabel;
  const excerpt = (placed?.excerpt ?? input.text).slice(0, MAX_EXCERPT);
  const mark = placed === null ? wholeToken(excerpt) : placed.mark;
  return {
    role: input.role,
    label,
    excerpt,
    locator: {
      label,
      ...(nodeId === undefined ? {} : { nodeId }),
      ...(start === undefined || end === undefined ? {} : { startOffset: start, endOffset: end }),
    },
    ...(mark === undefined || mark[1] > excerpt.length ? {} : { marks: [mark] }),
  };
}

function agrees(placed: PlacedPassage, text: string): boolean {
  if (placed.mark === undefined) return true;
  const words = placed.excerpt.slice(placed.mark[0], placed.mark[1]);
  return text.includes(words) || words.includes(text);
}

/** Without context the quote is the token itself, which is all of it. */
function wholeToken(excerpt: string): [number, number] | undefined {
  return excerpt.length === 0 || excerpt.length > 40 ? undefined : [0, excerpt.length];
}
