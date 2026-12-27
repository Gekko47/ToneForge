import { describeError, logger } from "../utils/logger";

/**
 * The pane's visibility, on a host that may not offer it.
 *
 * With a shared runtime (ADR-0193) closing the pane, or opening another add-in's over it,
 * hides the page and does not unload it. Collapsing it fires nothing.
 *
 * `Office.addin` exists only on a shared runtime, so its absence is normal and every
 * function here reports it instead of throwing.
 */

/** `Office.addin` resolves to the namespace in the declared types, so it is read once here. */
interface OfficeWithAddin {
  addin?: Office.Addin;
}

function currentAddin(): Office.Addin | null {
  try {
    const office = (globalThis as unknown as { Office?: OfficeWithAddin }).Office;
    return typeof office?.addin === "object" && office.addin !== null ? office.addin : null;
  } catch {
    return null;
  }
}

/** True while `showTaskpane` hides the pane itself, which is not the user closing it. */
let reopening = false;

/**
 * Open the pane, or bring it back, without reloading it. False when the host cannot.
 *
 * It is hidden first because Word counts a collapsed pane as shown: showing it again leaves
 * it collapsed and takes its icon off the side strip (seen in Word 16.0, ADR-0193).
 */
export async function showTaskpane(): Promise<boolean> {
  const addin = currentAddin();
  if (typeof addin?.showAsTaskpane !== "function") return false;
  reopening = true;
  try {
    await addin.hide?.();
    await addin.showAsTaskpane();
    return true;
  } catch (error) {
    logger.warn("Word did not open the pane", { error: describeError(error) });
    return false;
  } finally {
    reopening = false;
  }
}

/**
 * Subscribe to pane show/hide, or report that this host cannot.
 *
 * Returns a deregister function, or `null` when there is nothing to deregister
 * because the host has no such event. The caller must treat `null` as a designed
 * outcome: the page still reads the selection when it mounts, and the manual
 * control is still there.
 *
 * The returned function is asynchronous because Microsoft's is — it resolves once
 * the host has actually removed the handler — so a caller that awaits teardown
 * gets a real answer rather than a hopeful one.
 */
export async function watchTaskpaneVisibility(
  onVisible: () => void,
  onHidden?: () => void,
): Promise<(() => Promise<void>) | null> {
  const addin = currentAddin();
  const subscribe = addin?.onVisibilityModeChanged;
  if (typeof subscribe !== "function") return null;

  try {
    return await subscribe.call(addin, (message: Office.VisibilityModeChangedMessage) => {
      if (message.visibilityMode === "Taskpane") onVisible();
      else if (!reopening) onHidden?.();
    });
  } catch {
    // A host that refuses the subscription is a host without the shared runtime.
    return null;
  }
}
