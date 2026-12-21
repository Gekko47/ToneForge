/**
 * Controller for one style group decision apply (Batch 23).
 *
 * Applies through the narrow workspace service and reports the outcome to the
 * page, which owns the toast, the live re-scan and the item status. No document
 * text leaves the add-in and no mutation happens outside reviewed-apply.
 */
import { useCallback, useRef, useState } from "react";
import type { DeterministicReviewReport } from "../../analysis/deterministic/contracts";
import {
  applyStyleGroupResolution,
  type StyleResolutionApplyOutcome,
} from "./services/styleResolutionService";

export interface UseStyleGroupApplyOptions {
  report: DeterministicReviewReport | null;
  onApplied: (
    outcome: StyleResolutionApplyOutcome,
    groupKey: string,
    optionId: string,
  ) => void | Promise<void>;
}

export interface StyleGroupApplyController {
  busy: boolean;
  apply: (groupKey: string, optionId: string) => Promise<void>;
}

export function useStyleGroupApply({
  report,
  onApplied,
}: UseStyleGroupApplyOptions): StyleGroupApplyController {
  const [busy, setBusy] = useState(false);
  const reportRef = useRef(report);
  reportRef.current = report;
  const onAppliedRef = useRef(onApplied);
  onAppliedRef.current = onApplied;
  const busyRef = useRef(false);

  const apply = useCallback(async (groupKey: string, optionId: string): Promise<void> => {
    const current = reportRef.current;
    if (current === null || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const outcome = await applyStyleGroupResolution({ report: current, groupKey, optionId });
      await onAppliedRef.current(outcome, groupKey, optionId);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, apply };
}
