/** Fill the queue from the three engines and send each decision to its own. */
import { useRef, useState } from "react";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { ReportOutcome } from "./outcome";
import type { Place } from "./place";
import type { AdoptProfile } from "./useProfileAdoption";
import type { WorkspaceStore } from "./queueStore";
import type { ResolutionOption } from "./resolutions";
import type { LocalToneReport } from "../../analysis/tone/local/localTone";
import { isLocalTone, isScanned } from "./reviewItem";
import type { DocumentOnlyReviewController } from "./useDocumentOnlyReview";
import { useStyleQueue } from "./useStyleQueue";
import { useSubstanceItems } from "./useSubstanceItems";
import { useToneItems } from "./useToneItems";
import { useToneReplacement } from "./useToneReplacement";
import type { ToneResult } from "./useWorkspaceShellState";

export interface WorkspaceQueuesOptions {
  store: WorkspaceStore;
  style: DocumentOnlyReviewController;
  place: Place | undefined;
  toneResult: ToneResult | null;
  localTone: LocalToneReport | null;
  consistencyResult: ConsistencyReport | null;
  recheckSubstanceWithAi: () => void;
  adoptProfile: AdoptProfile;
  canUpdateProfile: boolean;
  onOutcome: ReportOutcome;
}

export function useWorkspaceQueues(options: WorkspaceQueuesOptions) {
  const { store, style, onOutcome } = options;
  const styleQueue = useStyleQueue({
    report: style.report,
    store,
    place: options.place,
    rescan: style.rescan,
    governance: style.governance,
    adoptProfile: options.adoptProfile,
    canUpdateProfile: options.canUpdateProfile,
    onOutcome,
  });
  const substance = useSubstanceItems(
    options.consistencyResult,
    store,
    options.recheckSubstanceWithAi,
    onOutcome,
    options.canUpdateProfile ? options.adoptProfile : undefined,
  );
  const toneReplacement = useToneReplacement(store, onOutcome);
  const tone = useToneItems(options.toneResult, store, toneReplacement.open, onOutcome, {
    report: options.localTone,
    place: options.place,
  });
  /* What the author typed to go with a skip. */
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  const typedRef = useRef(typed);
  typedRef.current = typed;

  function select(key: string, resolution: ResolutionOption): void {
    const item = store.getSnapshot().items.find((entry) => entry.key === key);
    if (item === undefined) return;
    if (isLocalTone(item)) tone.onResolution(item, resolution);
    else if (isScanned(item)) styleQueue.dispatch(item, resolution);
    else if (item.engine === "substance")
      substance.dispatch(item, resolution, typedRef.current[key]);
    else tone.onResolution(item, resolution);
  }

  function closePanels(): void {
    toneReplacement.close();
    substance.replacement.close();
  }

  return {
    select,
    closePanels,
    substance,
    tone,
    toneReplacement,
    typed,
    setTyped: (key: string, text: string) => setTyped((now) => ({ ...now, [key]: text })),
    /** A Style change is being applied, or the document is being scanned again. */
    writing: styleQueue.writing || style.status === "scanning",
  };
}
