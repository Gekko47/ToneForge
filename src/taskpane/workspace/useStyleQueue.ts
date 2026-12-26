/** Put the style report into the workspace queue and act on its decisions. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { DeterministicFinding } from "../../analysis/deterministic/contracts";
import type { DeterministicReviewReport } from "../../analysis/deterministic/contracts";
import type { GovernanceProfile } from "../../core/domain/GovernanceProfile";
import type { Finding } from "../../core/domain/Finding";
import { occurrenceKey } from "../occurrenceIdentity";
import { goToPassage } from "./goToPassage";
import { DISMISSED, SKIPPED, messageOf, type ReportOutcome } from "./outcome";
import type { Place } from "./place";
import { buildStyleItems } from "./presenters/styleItems";
import { changedSentence } from "./presenters/styleGroupSummary";
import type { ProfileAdoptionPatch } from "./presenters/styleGroupOptions";
import type { WorkspaceStore } from "./queueStore";
import type { ResolutionOption } from "./resolutions";
import type { ReviewItem } from "./reviewItem";
import { applyFindings } from "./services/findingApplyService";
import { applyStyleGroupResolution } from "./services/styleResolutionService";
import { occurrenceTargetFinding } from "./styleGroupTargets";

export interface StyleQueueOptions {
  report: DeterministicReviewReport | null;
  store: WorkspaceStore;
  place: Place | undefined;
  rescan: () => Promise<DeterministicReviewReport | null>;
  /** The policy in force now, so apply honours what the author unprotected. */
  governance: () => GovernanceProfile | undefined;
  adoptProfile: (groupKey: string, patch: ProfileAdoptionPatch) => void;
  canUpdateProfile: boolean;
  onOutcome: ReportOutcome;
}

const APPLY_FAILED = "Apply failed. Try again or skip this item.";

interface Applied {
  readonly verified: boolean;
  readonly changedCount: number;
  readonly refusal: string | null;
}

export interface StyleQueue {
  dispatch: (item: ReviewItem, resolution: ResolutionOption) => void;
  /** A change is being applied and checked; another cannot start yet. */
  writing: boolean;
}

export function useStyleQueue(options: StyleQueueOptions): StyleQueue {
  const { report, store, place, canUpdateProfile } = options;
  const latest = useRef(options);
  latest.current = options;
  const busy = useRef(false);
  const [writing, setWriting] = useState(false);
  const dispatchRef = useRef<(item: ReviewItem, resolution: ResolutionOption) => void>(
    () => undefined,
  );

  /* One write at a time: apply, keep what was fixed, then scan again. */
  const write = useCallback(
    async (
      key: string,
      settled: readonly string[],
      apply: () => Promise<Applied>,
      view: () => void,
    ): Promise<void> => {
      if (busy.current) return;
      busy.current = true;
      setWriting(true);
      const { onOutcome, rescan } = latest.current;
      try {
        const outcome = await apply();
        if (!outcome.verified) {
          onOutcome({ key, refused: true, text: outcome.refusal ?? APPLY_FAILED });
          // The document may have moved since the scan; scan it as it is now.
          await rescan();
          return;
        }
        const sentence = changedSentence(outcome.changedCount);
        settled.forEach((entry) => store.settle(entry, sentence));
        onOutcome({ key, text: sentence, view });
        await rescan();
      } catch (cause: unknown) {
        onOutcome({ key, refused: true, text: messageOf(cause, APPLY_FAILED) });
      } finally {
        busy.current = false;
        setWriting(false);
      }
    },
    [store],
  );

  useEffect(() => {
    if (report === null) return;
    const dismiss = (key: string): void => {
      store.setStatus(key, "notAnIssue");
      latest.current.onOutcome({ key, text: DISMISSED, undo: true });
    };
    const skip = (key: string): void => {
      store.setStatus(key, "acknowledged");
      latest.current.onOutcome({ key, text: SKIPPED, undo: true });
    };
    const goTo = (finding: Finding, key: string, anywhere = false): void =>
      void goToPassage(finding, key, latest.current.onOutcome, anywhere);
    const applyExact = (
      finding: DeterministicFinding,
      findings: readonly DeterministicFinding[],
    ): void => {
      void write(
        occurrenceKey(finding),
        findings.map(occurrenceKey),
        async () =>
          applyFindings({
            report,
            findingIds: findings.map((entry) => entry.id),
            governance: latest.current.governance(),
          }),
        () => goTo(finding, occurrenceKey(finding), true),
      );
    };
    const byId = new Map(report.findings.map((finding) => [finding.id, finding]));
    const presenter = buildStyleItems(report, {
      ...(place === undefined ? {} : { place }),
      accept: (finding) => applyExact(finding, [finding]),
      acceptAllOfType: (group) => {
        const findings = group.occurrenceIds.flatMap((id) => byId.get(id) ?? []);
        const [first] = findings;
        if (first !== undefined) applyExact(first, findings);
      },
      goTo: (finding) => goTo(finding, occurrenceKey(finding)),
      goToNote: (finding) =>
        void goToPassage(finding, occurrenceKey(finding), latest.current.onOutcome, false, true),
      skip: (finding) => skip(occurrenceKey(finding)),
      ignore: (finding) => dismiss(occurrenceKey(finding)),
      applyChoice: (group, optionId) => {
        const first = (report.variantOccurrences ?? []).find(
          (occurrence) => occurrence.groupKey === group.groupKey && occurrence.exempt === undefined,
        );
        void write(
          group.groupKey,
          [group.groupKey],
          async () =>
            applyStyleGroupResolution({
              report,
              groupKey: group.groupKey,
              optionId,
              governance: latest.current.governance(),
            }),
          () => {
            if (first !== undefined) goTo(occurrenceTargetFinding(first), group.groupKey, true);
          },
        );
      },
      ...(canUpdateProfile
        ? {
            updateProfile: (group, patch) => {
              latest.current.adoptProfile(group.groupKey, patch);
            },
          }
        : {}),
      goToOccurrence: (group, occurrence) =>
        goTo(occurrenceTargetFinding(occurrence), group.groupKey),
      skipGroup: (group) => skip(group.groupKey),
      ignoreGroup: (group) => dismiss(group.groupKey),
    });
    dispatchRef.current = presenter.onResolution;
    store.setItems("style", presenter.items);
  }, [report, store, place, canUpdateProfile, write]);

  const dispatch = useCallback<StyleQueue["dispatch"]>(
    (item, resolution) => dispatchRef.current(item, resolution),
    [],
  );
  return { dispatch, writing };
}
