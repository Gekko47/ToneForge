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

/** Compare a reported difference with the live document. No model is called. */
export async function recheckStatements(issue: ConsistencyIssue): Promise<LocalRecheck> {
  const snapshot = await getStructuredSnapshot();
  return recheckLocal(issue, snapshot.analysisText ?? snapshot.fullText ?? "");
}
