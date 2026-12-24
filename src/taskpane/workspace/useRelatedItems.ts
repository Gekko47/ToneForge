/** Keep the queue's cards linked to each other. Reads the document; no model. */
import { useEffect, useMemo, useState } from "react";
import { relatedFindings } from "../../analysis/combined/relatedFindings";
import { groupConsistencyIssues } from "../../analysis/consistency";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import { buildStructure } from "../../analysis/structure";
import type { DocumentStructure } from "../../analysis/structure/types";
import { getStructuredSnapshot } from "../../word/documentReader";
import { evidenceFor, withRelated } from "./relatedEvidence";
import type { ReviewItem } from "./reviewItem";
import { structureInputFrom } from "./useWorkspaceStale";

export function useRelatedItems(
  items: readonly ReviewItem[],
  report: ConsistencyReport | null,
): readonly ReviewItem[] {
  const [structure, setStructure] = useState<DocumentStructure | null>(null);
  // Links need two engines; until then the document is not read for them.
  const crossEngine = new Set(items.map((item) => item.engine)).size > 1;

  useEffect(() => {
    if (!crossEngine) return;
    let active = true;
    void (async () => {
      try {
        const snapshot = await getStructuredSnapshot();
        const built = buildStructure(structureInputFrom(snapshot));
        if (active) setStructure(built);
      } catch {
        // Without the document there are simply no links.
      }
    })();
    return () => {
      active = false;
    };
  }, [crossEngine, report]);

  return useMemo(() => {
    if (structure === null || !crossEngine) return items;
    const issues = new Map(
      groupConsistencyIssues(report?.issues ?? []).map((group) => [group.key, group.issues[0]]),
    );
    const evidence = evidenceFor(items, (key) => issues.get(key));
    return withRelated(items, relatedFindings(evidence, structure));
  }, [items, structure, crossEngine, report]);
}
