/**
 * Tone checked on this computer: no provider, no permission, nothing sent (ADR-0188).
 *
 * It reads the structure the page already took after the last scan, so an edit is
 * followed by the scan that follows it. It waits a tick, so Style is shown first.
 */
import { useEffect, useMemo, useState } from "react";
import type { DocumentStructure } from "../../analysis/structure";
import {
  localToneSettings,
  reviewToneLocally,
  type LocalToneFinding,
  type LocalToneReport,
  type TonePlace,
} from "../../analysis/tone/local/localTone";
import type { Finding } from "../../core/domain/Finding";
import { usePersistedState } from "../state/usePersistedState";
import { useSectionPurposes } from "./sectionPurposes";
import { placeFinding } from "./placeFinding";
import { activeTonePolicy } from "./useWorkspaceToneRun";

export function useLocalTone(structure: DocumentStructure | null): LocalToneReport | null {
  const state = usePersistedState();
  const [report, setReport] = useState<LocalToneReport | null>(null);
  /* Saving anything else must not read the document again. */
  const policy = useMemo(() => activeTonePolicy(), [state]);
  const chosen = JSON.stringify(
    policy === undefined ? null : [policy.semantic, policy.governance.editorial],
  );
  const purposes = useSectionPurposes();
  useEffect(() => {
    if (structure === null) {
      setReport(null);
      return;
    }
    const waiting = setTimeout(() => {
      setReport(
        reviewToneLocally(structure, {
          settings: localToneSettings(policy?.semantic),
          purposes,
          ...(policy === undefined
            ? {}
            : {
                policy: { semantic: policy.semantic, editorial: policy.governance.editorial },
              }),
        }),
      );
    }, 0);
    return () => clearTimeout(waiting);
  }, [structure, chosen, purposes]);
  return report;
}

/** What "Go to" needs to find one place in Word. */
export const placeAsFinding = (finding: LocalToneFinding, place: TonePlace): Finding =>
  placeFinding(`tone.${finding.check}`, finding.headline, place);
