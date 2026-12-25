/**
 * Local stale check for the review workspace (Batch 17 / W2.7b).
 *
 * When the pane regains focus, the document is re-read and diffed with
 * `diffBlocks`; open items whose passages point at changed blocks are counted
 * and the banner offers Re-check. The local re-check runs automatically: Style
 * re-scans and Substance items are marked `needsRecheck` without a provider
 * call (Batch 52 specialises the per-statement re-check).
 */
import { getStructuredSnapshot } from "../../word/documentReader";
import { useEffect, useRef, useState } from "react";
import {
  buildStructure,
  diffBlocks,
  type BuildStructureInput,
  type DocumentStructure,
} from "../../analysis/structure";
import { FormattingSnapshotSchema } from "../../formatting/formattingSnapshot";
import type { WorkspaceStore } from "./queueStore";
import { isResolvedStatus } from "./statuses";

/** Default reader: build the shared structure from one fresh snapshot. */
export async function readDocumentStructure(): Promise<DocumentStructure> {
  return buildStructure(structureInputFrom(await getStructuredSnapshot()));
}

/** The structure builder's input for one captured snapshot. */
export function structureInputFrom(
  snapshot: Awaited<ReturnType<typeof getStructuredSnapshot>>,
): BuildStructureInput {
  const fullText = snapshot.fullText ?? "";
  const formatting = FormattingSnapshotSchema.parse({
    id: snapshot.documentId,
    text: fullText,
    fullText,
    capturedAt: snapshot.capturedAt,
  });
  return {
    snapshot,
    formatting,
    fullText,
    analysisStart: snapshot.analysisStart ?? 0,
    analysisEnd: snapshot.analysisEnd ?? fullText.length,
  };
}

export interface WorkspaceStaleOptions {
  store: WorkspaceStore;
  /** Changes when a Style scan completes; a new scan resets the baseline. */
  styleReport: unknown;
  retryStyle: () => void;
  readStructure?: () => Promise<DocumentStructure>;
  /** Changes when the host reports the document content moved. */
  contentSignal?: number;
}

export interface WorkspaceStale {
  staleCount: number;
  /** The items whose text moved since the baseline. */
  staleKeys: ReadonlySet<string>;
  recheck: () => void;
  /** The structure the baseline was taken from, for placing passages. */
  structure: DocumentStructure | null;
}

/** Track changed blocks and offer the local automatic Re-check. */
export function useWorkspaceStale({
  store,
  styleReport,
  retryStyle,
  readStructure = readDocumentStructure,
  contentSignal = 0,
}: WorkspaceStaleOptions): WorkspaceStale {
  const [staleKeys, setStaleKeys] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [structure, setStructure] = useState<DocumentStructure | null>(null);
  const baselineRef = useRef<DocumentStructure | null>(null);
  const checkRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    if (styleReport === null || styleReport === undefined) return;
    let active = true;
    void readStructure()
      .then((structure) => {
        if (!active) return;
        baselineRef.current = structure;
        setStructure(structure);
        setStaleKeys(new Set<string>());
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [styleReport, readStructure]);

  checkRef.current = async () => {
    const baseline = baselineRef.current;
    if (baseline === null) return;
    try {
      const next = await readStructure();
      const diff = diffBlocks(baseline.blocks, next.blocks);
      const changed = new Set(
        [...diff.changed, ...diff.added, ...diff.removed].map((block) => block.nodeId),
      );
      const affected = store
        .getSnapshot()
        .items.filter((item) =>
          item.passages.some(
            (passage) =>
              passage.locator.nodeId !== undefined && changed.has(passage.locator.nodeId),
          ),
        );
      setStaleKeys(new Set(affected.map((item) => item.key)));
    } catch {
      // The document is not readable right now; keep the last known state.
    }
  };

  useEffect(() => {
    const onFocus = (): void => {
      void checkRef.current();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    if (contentSignal > 0) void checkRef.current();
  }, [contentSignal]);

  function recheck(): void {
    const snapshot = store.getSnapshot();
    snapshot.items.forEach((item) => {
      if (item.engine === "substance" && !isResolvedStatus(snapshot.statuses[item.key] ?? "open")) {
        store.setStatus(item.key, "needsRecheck", "The document changed; re-check this item.");
      }
    });
    setStaleKeys(new Set<string>());
    retryStyle();
  }

  return { staleCount: staleKeys.size, staleKeys, recheck, structure };
}
