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
import { FindingSchema, type Finding } from "../../core/domain/Finding";
import { usePersistedState } from "../state/usePersistedState";
import { activeTonePolicy } from "./useWorkspaceToneRun";

export function useLocalTone(structure: DocumentStructure | null): LocalToneReport | null {
  const state = usePersistedState();
  const [report, setReport] = useState<LocalToneReport | null>(null);
  /* Saving anything else must not read the document again. */
  const policy = useMemo(() => activeTonePolicy(), [state]);
  const chosen = JSON.stringify(
    policy === undefined ? null : [policy.semantic, policy.governance.editorial],
  );
  useEffect(() => {
    if (structure === null) {
      setReport(null);
      return;
    }
    const waiting = setTimeout(() => {
      setReport(
        reviewToneLocally(structure, {
          settings: localToneSettings(policy?.semantic),
          ...(policy === undefined
            ? {}
            : {
                policy: { semantic: policy.semantic, editorial: policy.governance.editorial },
              }),
        }),
      );
    }, 0);
    return () => clearTimeout(waiting);
  }, [structure, chosen]);
  return report;
}

/** What "Go to" needs to find one place in Word. */
export function placeAsFinding(finding: LocalToneFinding, place: TonePlace): Finding {
  return FindingSchema.parse({
    id: crypto.randomUUID(),
    kind: "semantic",
    category: `tone.${finding.check}`,
    range: { start: place.start, end: place.end, unit: "character" },
    message: finding.headline,
    severity: "info",
    evidence: place.text,
    ruleId: `tone:${finding.check}`,
    actionable: false,
    advisoryReason: "Tone differences are for the author to judge.",
    nodeIds: [place.nodeId],
    source: "deterministic",
    actual: place.text,
  });
}
