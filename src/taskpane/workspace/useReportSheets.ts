/** The sheets about the report as a whole, and the links that open them. */
import { useMemo, useSyncExternalStore } from "react";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../analysis/structure";
import { classifyStructure, purposeKey } from "../../analysis/tone/engine/sections";
import { loadState } from "../../core/state/persistence";
import { setNoteCheck } from "../../core/state/protection";
import type { ListSheetKind, ReportSheets } from "./components/ListSheets";
import type { ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import { correctPurpose, useSectionPurposes } from "./sectionPurposes";
import { useArgumentLists } from "./useArgumentLists";
import { useEarlierReport } from "./useEarlierReport";
import { useRequirementList } from "./useRequirementList";

interface ReportLink {
  readonly kind: ListSheetKind;
  readonly count?: number;
  /** The tab it belongs to, beside All. */
  readonly lens: "tone" | "substance";
}

export function useReportSheets(
  { structure }: { structure: DocumentStructure | null },
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  { sheet }: { sheet: ListSheetKind | null },
  {
    onOutcome,
    onConnect,
    rescan,
  }: { onOutcome: ReportOutcome; onConnect: () => void; rescan: () => unknown },
): { sheets: ReportSheets; links: readonly ReportLink[] } {
  const { statuses } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const argument = useArgumentLists(report, store, statuses, onOutcome);
  const requirements = useRequirementList(structure, onOutcome);
  const earlier = useEarlierReport(structure, sheet === "earlier", onOutcome, onConnect);
  const purposes = useSectionPurposes();
  const sections = useMemo(
    () =>
      structure === null
        ? []
        : classifyStructure(structure, purposes)
            .sections.filter(({ level }) => level > 0)
            .map((section) => ({
              key: purposeKey({ path: section.path, title: section.heading }),
              heading: section.heading,
              purpose: section.function,
            })),
    [structure, purposes],
  );
  const onCheckNotes = (checked: boolean): void => {
    const id = loadState().activeProfileId;
    if (id === null) return;
    setNoteCheck(id, checked);
    void rescan();
  };
  const toCheck = requirements.rows.filter(
    ({ state }) => state === "notFound" || state === "differs",
  ).length;
  const counted = (kind: ListSheetKind, count: number): ReportLink => ({
    kind,
    lens: "substance",
    ...(count > 0 ? { count } : {}),
  });
  return {
    sheets: {
      argument,
      requirements,
      earlier,
      sections: { sections, onCorrect: correctPurpose },
      onCheckNotes,
    },
    links: [
      ...(["questions", "assumptions"] as const).flatMap((kind) =>
        argument[kind].length > 0 ? [counted(kind, argument[kind].length)] : [],
      ),
      ...(structure === null
        ? []
        : [counted("requirements", toCheck), counted("earlier", earlier.rows.length)]),
      ...(sections.length === 0 ? [] : [{ kind: "sections", lens: "tone" } as const]),
    ],
  };
}
