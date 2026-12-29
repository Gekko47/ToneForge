/** Put the style report into the workspace queue and act on its decisions. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { DeterministicFinding } from "../../analysis/deterministic/contracts";
import type { DeterministicReviewReport } from "../../analysis/deterministic/contracts";
import type { GovernanceProfile } from "../../core/domain/GovernanceProfile";
import type { Finding } from "../../core/domain/Finding";
import { markStep } from "../../shared/utils/stepTimer";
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
import { applyWithTakeBack, type TakeBack } from "./services/takeBackService";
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

const TAKEN_BACK = "Taken back. The text is as it was.";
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
  /* Who is at work, and whether it is still writing or only scanning again. */
  const busy = useRef<{ writing: boolean } | null>(null);
  const [writing, setWriting] = useState(false);
  const dispatchRef = useRef<(item: ReviewItem, resolution: ResolutionOption) => void>(
    () => undefined,
  );

  /* The scan finds them again, and a finding that returns is open again. */
  const back = useCallback(async (key: string, takeBack: TakeBack): Promise<void> => {
    // Offered while the scan after the write still runs, so a press then must count.
    if (busy.current?.writing === true) return;
    const mine = { writing: true };
    busy.current = mine;
    setWriting(true);
    const { onOutcome, rescan } = latest.current;
    try {
      const { refusal } = await takeBack();
      onOutcome({
        key,
        anywhere: true,
        ...(refusal === null ? { text: TAKEN_BACK } : { refused: true, text: refusal }),
      });
      await rescan();
    } catch (cause: unknown) {
      onOutcome({ key, refused: true, anywhere: true, text: messageOf(cause, APPLY_FAILED) });
    } finally {
      if (busy.current === mine) busy.current = null;
      setWriting(busy.current !== null);
    }
  }, []);

  /* One write at a time: apply, keep what was fixed, then scan again. */
  const write = useCallback(
    async (
      key: string,
      settled: readonly string[],
      apply: () => Promise<Applied>,
      view: () => void,
    ): Promise<void> => {
      if (busy.current !== null) return;
      const mine = { writing: true };
      busy.current = mine;
      setWriting(true);
      const { onOutcome, rescan } = latest.current;
      try {
        const started = latest.current.report?.documentIdentity.contentHash ?? "";
        const { outcome, takeBack } = await applyWithTakeBack(started, apply);
        if (!outcome.verified) {
          onOutcome({ key, refused: true, text: outcome.refusal ?? APPLY_FAILED });
          // The document may have moved since the scan; scan it as it is now.
          await rescan();
          return;
        }
        const sentence = changedSentence(outcome.changedCount);
        settled.forEach((entry) => store.settle(entry, sentence));
        mine.writing = false;
        const offer = takeBack === null ? {} : { takeBack: () => void back(key, takeBack) };
        onOutcome({ key, text: sentence, view, ...offer });
        await rescan();
      } catch (cause: unknown) {
        onOutcome({ key, refused: true, text: messageOf(cause, APPLY_FAILED) });
      } finally {
        if (busy.current === mine) busy.current = null;
        setWriting(busy.current !== null);
      }
    },
    [store, back],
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
    // After the list has rendered.
    setTimeout(() => markStep("9 findings shown", { findings: presenter.items.length }), 0);
  }, [report, store, place, canUpdateProfile, write]);

  const dispatch = useCallback<StyleQueue["dispatch"]>(
    (item, resolution) => dispatchRef.current(item, resolution),
    [],
  );
  return { dispatch, writing };
}
