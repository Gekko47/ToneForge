/** Re-check action service (D14): the only workspace crossing into a re-check. */
import {
  recheckTone,
  type ToneRecheckOptions,
  type ToneRecheckResult,
} from "../../../analysis/tone/recheck";
import type { ConsistencyIssue } from "../../../analysis/consistency/contracts/report";
import {
  recheckLocal,
  type LocalRecheck,
} from "../../../analysis/consistency/recheck/localRecheck";
import { getStructuredSnapshot } from "../../../word/documentReader";

export type { ToneRecheckOptions, ToneRecheckResult };

export function recheckToneReport(
  request: unknown,
  options: ToneRecheckOptions,
): Promise<ToneRecheckResult> {
  return recheckTone(request, options);
}

/** Whether the document still holds every one of these quotations. No model is called. */
export async function stillQuoted(quotes: readonly string[]): Promise<boolean> {
  const snapshot = await getStructuredSnapshot();
  const text = snapshot.analysisText ?? snapshot.fullText ?? "";
  return quotes.every((quote) => text.includes(quote));
}

/** Compare a reported difference with the live document. No model is called. */
export async function recheckStatements(issue: ConsistencyIssue): Promise<LocalRecheck> {
  const snapshot = await getStructuredSnapshot();
  return recheckLocal(issue, snapshot.analysisText ?? snapshot.fullText ?? "");
}
