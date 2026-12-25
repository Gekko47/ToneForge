/** Turn tracked editing on, the same way wherever the author asks for it. */
import { prepareReformatHost, setTrackedEditingEnabled } from "../../reformat";
import type { WordCapabilities } from "../../word/capabilityProbe";

export const TRACKED_ENABLED_MESSAGE =
  "Tracked editing is enabled. Apply still re-checks every change against this host.";
export const TRACKED_UNSUPPORTED_MESSAGE =
  "This Word host does not expose the revision capability required for tracked editing.";

export interface EnableTrackedEditingResult {
  readonly enabled: boolean;
  readonly message: string;
  readonly capabilities: WordCapabilities | null;
}

/**
 * The intent is stored first so controls reflect it while the non-destructive
 * probe runs; a host that refuses reverts it and says why.
 */
export async function enableTrackedEditing(): Promise<EnableTrackedEditingResult> {
  setTrackedEditingEnabled(true);
  const refuse = (
    message: string,
    capabilities: WordCapabilities | null,
  ): EnableTrackedEditingResult => {
    setTrackedEditingEnabled(false);
    return { enabled: false, message, capabilities };
  };
  try {
    const capabilities = await prepareReformatHost();
    if (!capabilities.supportsRevisions) return refuse(TRACKED_UNSUPPORTED_MESSAGE, capabilities);
    return { enabled: true, message: TRACKED_ENABLED_MESSAGE, capabilities };
  } catch (error: unknown) {
    return refuse(
      error instanceof Error
        ? `Tracked editing could not be prepared: ${error.message}`
        : "Tracked editing could not be prepared. Check the host diagnostics and retry.",
      null,
    );
  }
}
