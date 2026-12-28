/**
 * Asking an AI about the opinions that the words alone do not settle (SB-22, ADR-0203).
 *
 * It has its own permission, and its own Send for each comparison. What comes back lives
 * here only, beside the earlier report, and goes when that does.
 */
import { useEffect, useRef, useState } from "react";
import { askAboutViews, viewsToSend, type ViewsAsked } from "../../analysis/earlier/askAboutViews";
import type { EarlierComparison } from "../../analysis/earlier/compareReports";
import { loadState } from "../../core/state/index";
import { grantFeatureConsent, registerFeatureWork } from "../settings/aiConsentActions";
import { aiFeatureDescriptor } from "../settings/aiFeatureDisclosure";
import { decisionProviderFromState } from "../settings/providerComposition";
import { providerLabel } from "../settings/settingsModel";
import { toneRoleFromState } from "../settings/toneRole";
import { usePersistedState } from "../state/usePersistedState";
import type { AskViewsProps } from "./components/AskViews";

export interface ViewsAskedState {
  panel: AskViewsProps | null;
  found: ViewsAsked | null;
}

export function useViewsAsked(
  comparison: EarlierComparison | null,
  onConnect: () => void,
): ViewsAskedState {
  const { settings, ...rest } = usePersistedState();
  const [found, setFound] = useState<{ of: EarlierComparison; asked: ViewsAsked } | null>(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);

  const stop = (): void => {
    run.current?.abort();
    run.current = null;
    setRunning(false);
  };
  const forget = useRef<() => void>(() => undefined);
  forget.current = () => {
    stop();
    setFound(null);
    setFailure(null);
  };
  useEffect(() => {
    const dispose = registerFeatureWork("earlierReview", () => forget.current());
    return () => {
      dispose();
      run.current?.abort();
    };
  }, [settings.earlierReviewConsent]);
  /* Another file, or an edit, is another comparison: what was asked before is not about it. */
  useEffect(() => () => forget.current(), [comparison]);

  const role = toneRoleFromState({ settings, ...rest });
  const connected = role.role === "consistency_decision";

  async function send(): Promise<void> {
    if (comparison === null) return;
    // Read again at Send, so that nothing leaves after permission is withdrawn.
    const state = loadState();
    const provider = decisionProviderFromState(state);
    if (state.settings.earlierReviewConsent !== true || provider?.answersQuestions !== true) return;
    stop();
    const own = new AbortController();
    run.current = own;
    setFailure(null);
    setRunning(true);
    try {
      const asked = await askAboutViews(comparison.unsettled, {
        provider,
        includeRawText: true,
        signal: own.signal,
      });
      if (run.current === own && !own.signal.aborted) setFound({ of: comparison, asked });
    } catch (error: unknown) {
      if (run.current === own && !own.signal.aborted) {
        setFailure(error instanceof Error ? error.message : "The AI could not be asked.");
      }
    } finally {
      if (run.current === own) {
        run.current = null;
        setRunning(false);
      }
    }
  }

  const current = found !== null && found.of === comparison ? found.asked : null;
  const opinions = comparison?.unsettled.length ?? 0;
  if (comparison === null || opinions === 0) return { panel: null, found: null };
  return {
    found: current,
    panel: {
      opinions,
      sends: viewsToSend(comparison),
      phase: running
        ? "running"
        : current !== null
          ? "done"
          : !connected
            ? "connect"
            : settings.earlierReviewConsent === true
              ? "ready"
              : "allow",
      destination: `To: ${providerLabel(role.providerName)} · ${role.model}`,
      disclosure: aiFeatureDescriptor("earlierReview").disclosure,
      notRead: current?.notRead ?? 0,
      failure,
      onConnect,
      onAllow: () => void grantFeatureConsent("earlierReview", "run-panel"),
      onSend: () => void send(),
      onStop: stop,
    },
  };
}
