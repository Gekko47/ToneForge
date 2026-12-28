/** Decide whether a re-check may run, then dispatch the injected service. */
import { grantCovers, type SessionGrant } from "./sessionGrant";

export const RECHECK_NEEDS_SEND =
  "Choose Review again, then Send: the document, provider or model has changed since the last run.";

export async function coordinateRecheck<Result>(input: {
  grant: SessionGrant | null;
  request: SessionGrant;
  consentGranted: boolean;
  run: () => Promise<Result>;
}): Promise<{ status: "ran"; result: Result } | { status: "needs-send"; reason: string }> {
  if (!input.consentGranted || !grantCovers(input.grant, input.request)) {
    return { status: "needs-send", reason: RECHECK_NEEDS_SEND };
  }
  return { status: "ran", result: await input.run() };
}
