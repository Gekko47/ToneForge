/**
 * Local stale check for the review workspace (Batch 17 / W2.7b).
 *
 * When the pane regains focus, the document is re-read and diffed with
 * `diffBlocks`. Style re-scans by itself; Tone and Substance items whose quoted
 * words have gone are counted, and the banner offers Re-check, which marks
 * Substance items `needsRecheck` without a provider call.
 */
import { getStructuredSnapshot } from "../../word/documentReader";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildStructure,
  diffBlocks,
  type BuildStructureInput,
  type DocumentStructure,
} from "../../analysis/structure";
import { timed } from "../../shared/utils/stepTimer";
import { FormattingSnapshotSchema } from "../../formatting/formattingSnapshot";
import type { WorkspaceStore } from "./queueStore";
import { isScanned } from "./reviewItem";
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
  /** Scan Style again if the text moved. */
  refreshStyle?: () => Promise<boolean | void>;
  readStructure?: () => Promise<DocumentStructure>;
  /** Changes when the host reports the document content moved. */
  contentSignal?: number;
}

export interface WorkspaceStale {
  staleCount: number;
  /** The items whose text moved since the baseline. */
  staleKeys: ReadonlySet<string>;
  recheck: () => void;
  /** Look at the document again. */
  check: () => void;
  /** The structure the baseline was taken from, for placing passages. */
  structure: DocumentStructure | null;
}

type Items = ReturnType<WorkspaceStore["getSnapshot"]>["items"];

/**
 * The quoted words of the model findings. Style is scanned again instead, and a
 * Tone passage without an offset is a description, not a quotation.
 */
function quotations(items: Items): { id: string; key: string; words: string }[] {
  return items.flatMap((item) =>
    isScanned(item)
      ? []
      : item.passages.flatMap((passage, index) => {
          const quoted = item.engine === "substance" || passage.locator.startOffset !== undefined;
          const words = passage.excerpt.trim();
          return quoted && words.length > 0
            ? [{ id: `${item.key}:${index}`, key: item.key, words }]
            : [];
        }),
  );
}

const textOf = (structure: DocumentStructure): string =>
  structure.blocks.map((block) => block.text).join("\n");

/** The text without its spacing, to tell a change of words from any other. */
export const wordsOnly = (parts: readonly { readonly text?: string | undefined }[]): string =>
  parts.map(({ text = "" }) => text.replace(/\s+/g, "")).join("");

/** Track changed text and offer the local automatic Re-check. */
export function useWorkspaceStale({
  store,
  styleReport,
  retryStyle,
  refreshStyle,
  readStructure = readDocumentStructure,
  contentSignal = 0,
}: WorkspaceStaleOptions): WorkspaceStale {
  const [staleKeys, setStaleKeys] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [structure, setStructure] = useState<DocumentStructure | null>(null);
  const baselineRef = useRef<DocumentStructure | null>(null);
  /* Quotations once found in the document, so their absence means a change. */
  const seenRef = useRef(new Set<string>());
  const checkRef = useRef<() => Promise<void>>(async () => undefined);

  /* The quotations that have gone from this text. */
  function gone(current: DocumentStructure): string[] {
    const now = textOf(current);
    const then = baselineRef.current === null ? "" : textOf(baselineRef.current);
    return quotations(store.getSnapshot().items).flatMap(({ id, key, words }) => {
      if (now.includes(words)) {
        seenRef.current.add(id);
        return [];
      }
      return seenRef.current.has(id) || then.includes(words) ? [key] : [];
    });
  }
  const goneRef = useRef(gone);
  goneRef.current = gone;

  /* Note each quotation as it arrives, while the baseline still holds it. */
  useEffect(
    () =>
      store.subscribe(() => {
        const baseline = baselineRef.current;
        if (baseline !== null) goneRef.current(baseline);
      }),
    [store],
  );

  useEffect(() => {
    if (styleReport === null || styleReport === undefined) return;
    let active = true;
    void timed("after result: read to place findings", readStructure)
      .then((next) => {
        if (!active) return;
        const changed = goneRef.current(next);
        baselineRef.current = next;
        goneRef.current(next);
        setStructure(next);
        setStaleKeys(new Set(changed));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [styleReport, readStructure]);

  checkRef.current = async () => {
    // A new Style scan reads the document and judges the quotations again (above).
    if ((await refreshStyle?.()) === true) return;
    const baseline = baselineRef.current;
    if (baseline === null) return;
    try {
      const next = await timed("5 read for out-of-date check", readStructure);
      const diff = diffBlocks(baseline.blocks, next.blocks);
      const changed = new Set(
        [...diff.changed, ...diff.added, ...diff.removed].map((block) => block.nodeId),
      );
      const affected = store
        .getSnapshot()
        .items.filter(
          (item) =>
            !isScanned(item) &&
            item.passages.some(
              (passage) =>
                passage.locator.nodeId !== undefined && changed.has(passage.locator.nodeId),
            ),
        );
      setStaleKeys(new Set([...affected.map((item) => item.key), ...goneRef.current(next)]));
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

  const check = useCallback((): void => {
    void checkRef.current();
  }, []);

  function recheck(): void {
    const snapshot = store.getSnapshot();
    snapshot.items.forEach((item) => {
      const open = !isResolvedStatus(snapshot.statuses[item.key] ?? "open");
      if (item.engine === "substance" && !isScanned(item) && open) {
        store.setStatus(item.key, "needsRecheck", "The document changed; re-check this item.");
      }
    });
    seenRef.current.clear();
    baselineRef.current = null;
    setStaleKeys(new Set<string>());
    retryStyle();
  }

  return { staleCount: staleKeys.size, staleKeys, recheck, check, structure };
}
