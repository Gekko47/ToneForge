/** The sheets about the report as a whole, and the links that open them. */
import { useSyncExternalStore } from "react";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../analysis/structure";
import type { ListSheetKind, ReportSheets } from "./components/ListSheets";
import type { ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import { useArgumentLists } from "./useArgumentLists";
import { useEarlierReport } from "./useEarlierReport";
import { useRequirementList } from "./useRequirementList";

export function useReportSheets(
  { structure }: { structure: DocumentStructure | null },
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  { sheet }: { sheet: ListSheetKind | null },
  { onOutcome, onConnect }: { onOutcome: ReportOutcome; onConnect: () => void },
): { sheets: ReportSheets; links: readonly { kind: ListSheetKind; count?: number }[] } {
  const { statuses } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const argument = useArgumentLists(report, store, statuses, onOutcome);
  const requirements = useRequirementList(structure, onOutcome);
  const earlier = useEarlierReport(structure, sheet === "earlier", onOutcome, onConnect);
  const toCheck = requirements.rows.filter(
    ({ state }) => state === "notFound" || state === "differs",
  ).length;
  const counted = (kind: ListSheetKind, count: number) => (count > 0 ? { kind, count } : { kind });
  return {
    sheets: { argument, requirements, earlier },
    links: [
      ...(["questions", "assumptions"] as const).flatMap((kind) =>
        argument[kind].length > 0 ? [{ kind, count: argument[kind].length }] : [],
      ),
      ...(structure === null
        ? []
        : [counted("requirements", toCheck), counted("earlier", earlier.rows.length)]),
    ],
  };
}
