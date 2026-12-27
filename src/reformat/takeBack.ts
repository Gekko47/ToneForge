/** Offers to take back a group of changes as one step, straight after it is written (ADR-0204). */
import { getStructuredSnapshot } from "../word/documentReader";
import { newlyTracked, readTrackedList, rejectWritten } from "../word/takeBack";

export const TAKE_BACK_LATE =
  "The document has changed since, so nothing was taken back. Use Reject on Word's Review tab.";
export const TAKE_BACK_UNSURE =
  "The text is not quite as it was before. Check it on Word's Review tab.";

export interface TakenBack {
  readonly verified: boolean;
  readonly refusal: string | null;
}

export type TakeBack = () => Promise<TakenBack>;

/** What to offer is a convenience, so a failed read costs the offer and not the change. */
const listOrNone = () => readTrackedList().catch(() => null);

/**
 * Runs a write and, if it was verified, says how to take back exactly what it added.
 * `docHash` is the text the write started from, which the apply path has just checked.
 */
export async function applyWithTakeBack<T extends { readonly verified: boolean }>(
  docHash: string,
  apply: () => Promise<T>,
): Promise<{ outcome: T; takeBack: TakeBack | null }> {
  const before = await listOrNone();
  const outcome = await apply();
  if (before === null || !outcome.verified) return { outcome, takeBack: null };
  const after = await listOrNone();
  const ours = after === null ? null : newlyTracked(before, after);
  if (after === null || ours === null) return { outcome, takeBack: null };
  const takeBack: TakeBack = async () => {
    if (!(await rejectWritten(after, ours))) return { verified: false, refusal: TAKE_BACK_LATE };
    const { contentHash } = await getStructuredSnapshot();
    return contentHash === docHash
      ? { verified: true, refusal: null }
      : { verified: false, refusal: TAKE_BACK_UNSURE };
  };
  return { outcome, takeBack };
}
