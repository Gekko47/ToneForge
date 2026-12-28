/** Turn tracked editing on, the same way wherever the author asks for it. */
import { prepareReformatHost, setTrackedEditingEnabled } from "../../reformat";
import type { WordCapabilities } from "../../word/capabilityProbe";

export const TRACKED_ENABLED_MESSAGE =
  "Changes are on. Each one appears in Word as a tracked change.";
export const TRACKED_UNSUPPORTED_MESSAGE =
  "This version of Word cannot track ToneForge’s changes, so changes stay off.";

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
        ? `Word could not get ready for tracked changes: ${error.message}`
        : "Word could not get ready for tracked changes. Try again.",
      null,
    );
  }
}
