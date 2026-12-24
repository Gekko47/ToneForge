/** Re-check action service (D14): the only workspace crossing into a re-check. */
import {
  recheckTone,
  type ToneRecheckOptions,
  type ToneRecheckResult,
} from "../../../analysis/tone/recheck";

export type { ToneRecheckOptions, ToneRecheckResult };

export function recheckToneReport(
  request: unknown,
  options: ToneRecheckOptions,
): Promise<ToneRecheckResult> {
  return recheckTone(request, options);
}
