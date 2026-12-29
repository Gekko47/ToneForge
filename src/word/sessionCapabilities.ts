/**
 * What this Word can do, asked once and shared (ADR-0212).
 *
 * The test is many Word calls, and was run again for every scan and twice at once on
 * opening. A change is still tested afresh before it is written (`trackedEditing.ts`).
 */
import { probeWordCapabilities, type WordCapabilities } from "./capabilityProbe";

/** These decide which checks run, and the test reports a passing fault as "cannot". */
const DECIDES_CHECKS = [
  "supportsStyleRead",
  "supportsParagraphFormatRead",
  "supportsTables",
  "supportsSections",
  "supportsHeadersFooters",
] as const;

let shared: Promise<WordCapabilities> | null = null;

/** The shared answer. One that would leave checks out is not kept, so the next scan asks again. */
export function sessionCapabilities(): Promise<WordCapabilities> {
  shared ??= probeWordCapabilities().then(
    (capabilities) => {
      if (!DECIDES_CHECKS.every((name) => capabilities?.[name] === true)) shared = null;
      return capabilities;
    },
    (error: unknown) => {
      shared = null;
      throw error;
    },
  );
  return shared;
}
