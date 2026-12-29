import {
  acceptAllText,
  withOpeningDeletion,
  type AcceptAllText,
  type ListedRevision,
} from "./acceptAllText";

/**
 * The revisions the body opens with: inserted text, then what was deleted after it.
 * Empty when the first revision is anything else, or when the host cannot say, which
 * leaves the reviewed view as Word gave it.
 */
async function readOpeningRevisions(context: Office.Context): Promise<ListedRevision[]> {
  const { body } = context.document;
  if (typeof body.getTrackedChanges !== "function") return [];
  try {
    const collection = body.getTrackedChanges();
    collection.load(["items/type", "items/text"]);
    await context.sync();
    const items = collection.items.filter(({ type }) => type === "Added" || type === "Deleted");
    const firstDeleted = items.findIndex(({ type }) => type === "Deleted");
    if (firstDeleted <= 0) return [];
    const nextAdded = items.findIndex(({ type }, at) => at > firstDeleted && type === "Added");
    const opening = items.slice(0, nextAdded < 0 ? items.length : nextAdded).map((item) => {
      const range = item.getRange();
      range.load(["start", "end"]);
      return { type: item.type, text: item.text, range };
    });
    await context.sync();
    return opening.map(({ type, text, range }) => ({
      type,
      text,
      start: range.start ?? -1,
      end: range.end ?? -1,
    }));
  } catch {
    return [];
  }
}

/**
 * `body.text` less its tracked deletions, never Word's own marks (ADR-0206), with the
 * one deletion Word's reviewed view can keep taken out too (ADR-0175). Null when the
 * two views cannot be reconciled.
 */
export async function readAcceptAllText(
  context: Office.Context,
  reviewedView: string,
  rawText: string,
): Promise<AcceptAllText | null> {
  const accepted = acceptAllText(reviewedView, rawText);
  if (accepted === null) return null;
  return withOpeningDeletion(accepted, rawText, await readOpeningRevisions(context));
}
