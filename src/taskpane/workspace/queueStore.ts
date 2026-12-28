/**
 * The workspace store: one external store per mounted workspace.
 *
 * There is deliberately no module singleton. `createWorkspaceStore()` returns
 * an independent store suitable for React's `useSyncExternalStore`:
 * `setItems(engine, items)` replaces one engine's queue while preserving the
 * status and note of every item whose key persists; `setStatus`, `nextOpen`,
 * `filterItems` and `counts` act on that snapshot. Per-engine progress updates
 * are throttled to at most one write per 100 ms, and `dispose()` stops timers
 * and listeners. Nothing is persisted or logged.
 */
import { ENGINE_IDS, type EngineId } from "./statuses";
import { ItemStatusSchema, type ItemStatus, isResolvedStatus } from "./statuses";
import type { ReviewItem } from "./reviewItem";
import { carryOver } from "./carryOver";

export interface WorkspaceCounts {
  /** Items that are not fixed, acknowledged or marked not an issue. */
  readonly open: number;
  /** fixed + acknowledged + notAnIssue. */
  readonly resolved: number;
}

export interface EngineProgress {
  fraction?: number | undefined;
  message?: string | undefined;
  phase?: string | undefined;
}

export type WorkspaceStatusFilter = ItemStatus | "open" | "resolved" | "all";

export interface WorkspaceFilters {
  engine?: EngineId | undefined;
  section?: string | undefined;
  priority?: ReviewItem["priority"] | undefined;
  status?: WorkspaceStatusFilter | undefined;
}

export interface WorkspaceSnapshot {
  readonly items: readonly ReviewItem[];
  readonly itemsByEngine: Readonly<Record<EngineId, readonly ReviewItem[]>>;
  readonly statuses: Readonly<Record<string, ItemStatus>>;
  readonly notes: Readonly<Record<string, string>>;
  readonly progress: Readonly<Partial<Record<EngineId, EngineProgress>>>;
  readonly counts: WorkspaceCounts;
}

export interface WorkspaceStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): WorkspaceSnapshot;
  getServerSnapshot(): WorkspaceSnapshot;
  setItems(engine: EngineId, items: readonly ReviewItem[]): void;
  setStatus(key: string, status: ItemStatus, note?: string): void;
  /**
   * Keep an item as fixed after a verified apply, even though the next scan no
   * longer reports it. Session only. An item that returns is open again.
   */
  settle(key: string, note?: string): void;
  /** Told when a re-scan moves items to new keys, before the change publishes. */
  subscribeRenames(listener: (renames: ReadonlyMap<string, string>) => void): () => void;
  /** Drop one engine's items, including settled ones and their excerpts, but for those kept. */
  clear(engine: EngineId, keep?: (item: ReviewItem) => boolean): void;
  getStatus(key: string): ItemStatus | undefined;
  getNote(key: string): string | undefined;
  nextOpen(afterKey?: string | null): string | null;
  filterItems(filters?: WorkspaceFilters): ReviewItem[];
  counts(): WorkspaceCounts;
  setProgress(progress: EngineProgress & { engine: EngineId }): void;
  setProgress(engine: EngineId, progress: EngineProgress): void;
  dispose(): void;
}

const PROGRESS_THROTTLE_MS = 100;

function emptyByEngine(): Record<EngineId, ReviewItem[]> {
  return { style: [], tone: [], substance: [] };
}

function sectionMatches(item: ReviewItem, section: string): boolean {
  return item.passages.some(
    (passage) =>
      passage.locator.section === section ||
      passage.locator.sectionPath?.includes(section) === true,
  );
}

function matchesFilters(
  item: ReviewItem,
  status: ItemStatus,
  filters: WorkspaceFilters | undefined,
): boolean {
  if (filters === undefined) return true;
  if (filters.engine !== undefined && item.engine !== filters.engine) return false;
  if (filters.priority !== undefined && item.priority !== filters.priority) return false;
  if (filters.section !== undefined && !sectionMatches(item, filters.section)) return false;
  if (filters.status !== undefined && filters.status !== "all") {
    if (filters.status === "open") {
      if (isResolvedStatus(status)) return false;
    } else if (filters.status === "resolved") {
      if (!isResolvedStatus(status)) return false;
    } else if (status !== filters.status) {
      return false;
    }
  }
  return true;
}

/** Create one independent workspace store. Never a module singleton. */
export function createWorkspaceStore(): WorkspaceStore {
  let itemsByEngine: Record<EngineId, ReviewItem[]> = emptyByEngine();
  let settled: Record<EngineId, ReviewItem[]> = emptyByEngine();
  let statuses: Record<string, ItemStatus> = {};
  let notes: Record<string, string> = {};
  let progressByEngine: Partial<Record<EngineId, EngineProgress>> = {};
  const listeners = new Set<() => void>();
  const renameListeners = new Set<(renames: ReadonlyMap<string, string>) => void>();
  let disposed = false;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingProgress: Partial<Record<EngineId, EngineProgress>> = {};
  let lastProgressWrite = Number.NEGATIVE_INFINITY;

  function engineItems(engine: EngineId): ReviewItem[] {
    return [...itemsByEngine[engine], ...settled[engine]];
  }

  function allItems(): ReviewItem[] {
    return ENGINE_IDS.flatMap(engineItems);
  }

  function computeCounts(items: readonly ReviewItem[]): WorkspaceCounts {
    let resolved = 0;
    items.forEach((item) => {
      const status = statuses[item.key] ?? "open";
      if (isResolvedStatus(status)) resolved += 1;
    });
    return { open: items.length - resolved, resolved };
  }

  function buildSnapshot(): WorkspaceSnapshot {
    const items = allItems();
    return {
      items,
      itemsByEngine: {
        style: engineItems("style"),
        tone: engineItems("tone"),
        substance: engineItems("substance"),
      },
      statuses: { ...statuses },
      notes: { ...notes },
      progress: { ...progressByEngine },
      counts: computeCounts(items),
    };
  }

  let snapshot: WorkspaceSnapshot = buildSnapshot();

  function publish(): void {
    snapshot = buildSnapshot();
    listeners.forEach((listener) => {
      listener();
    });
  }

  function flushProgress(now: number): void {
    const pending = pendingProgress;
    pendingProgress = {};
    const entries = ENGINE_IDS.filter((engine) => pending[engine] !== undefined);
    if (entries.length === 0) return;
    const next = { ...progressByEngine };
    entries.forEach((engine) => {
      const progress = pending[engine];
      if (progress !== undefined) next[engine] = progress;
    });
    lastProgressWrite = now;
    progressByEngine = next;
    publish();
  }

  function scheduleProgress(engine: EngineId, progress: EngineProgress): void {
    if (disposed) return;
    pendingProgress = { ...pendingProgress, [engine]: progress };
    const now = Date.now();
    const remaining = PROGRESS_THROTTLE_MS - (now - lastProgressWrite);
    if (remaining <= 0) {
      if (progressTimer !== null) {
        clearTimeout(progressTimer);
        progressTimer = null;
      }
      flushProgress(now);
      return;
    }
    if (progressTimer !== null) return;
    progressTimer = setTimeout(() => {
      progressTimer = null;
      if (disposed) return;
      flushProgress(Date.now());
    }, remaining);
  }

  function setProgress(
    first: (EngineProgress & { engine: EngineId }) | EngineId,
    second?: EngineProgress,
  ): void {
    if (disposed) return;
    if (typeof first === "string") {
      if (second === undefined) return;
      scheduleProgress(first, second);
      return;
    }
    const { engine, ...progress } = first;
    scheduleProgress(engine, progress);
  }

  /** Keep statuses and notes for the items that exist, and only those. */
  function reconcile(): void {
    const nextStatuses: Record<string, ItemStatus> = {};
    const nextNotes: Record<string, string> = {};
    allItems().forEach((item) => {
      nextStatuses[item.key] = statuses[item.key] ?? "open";
      const note = notes[item.key];
      if (note !== undefined) nextNotes[item.key] = note;
    });
    statuses = nextStatuses;
    notes = nextNotes;
  }

  function setItems(engine: EngineId, items: readonly ReviewItem[]): void {
    if (disposed) return;
    const next = [...items];
    const carried = carryOver({
      previous: itemsByEngine[engine],
      next,
      settled: settled[engine],
      statuses,
      notes,
    });
    const { matched } = carried;
    statuses = carried.statuses;
    notes = carried.notes;
    settled = { ...settled, [engine]: carried.settled };
    itemsByEngine = { ...itemsByEngine, [engine]: next };
    reconcile();
    const renames = new Map([...matched].filter(([from, to]) => from !== to));
    if (renames.size > 0) renameListeners.forEach((listener) => listener(renames));
    publish();
  }

  function settle(key: string, note?: string): void {
    if (disposed) return;
    const engine = ENGINE_IDS.find((id) => itemsByEngine[id].some((item) => item.key === key));
    const item =
      engine === undefined ? undefined : itemsByEngine[engine].find((i) => i.key === key);
    if (engine === undefined || item === undefined) return;
    itemsByEngine = {
      ...itemsByEngine,
      [engine]: itemsByEngine[engine].filter((entry) => entry.key !== key),
    };
    settled = { ...settled, [engine]: [...settled[engine], item] };
    statuses = { ...statuses, [key]: "fixed" };
    if (note !== undefined) notes = { ...notes, [key]: note };
    publish();
  }

  function clear(engine: EngineId, keep: (item: ReviewItem) => boolean = () => false): void {
    if (disposed) return;
    if (engineItems(engine).every(keep)) return;
    itemsByEngine = { ...itemsByEngine, [engine]: itemsByEngine[engine].filter(keep) };
    settled = { ...settled, [engine]: settled[engine].filter(keep) };
    reconcile();
    publish();
  }

  function setStatus(key: string, statusInput: ItemStatus, note?: string): void {
    if (disposed) return;
    const status = ItemStatusSchema.parse(statusInput);
    if (!snapshot.items.some((item) => item.key === key)) return;
    const sameStatus = (statuses[key] ?? "open") === status;
    const nextNote = note?.trim();
    const hasNote = nextNote !== undefined && nextNote.length > 0;
    const sameNote = hasNote ? notes[key] === nextNote : notes[key] === undefined;
    if (sameStatus && sameNote) return;
    statuses = { ...statuses, [key]: status };
    const nextNotes = { ...notes };
    if (hasNote) nextNotes[key] = nextNote;
    else delete nextNotes[key];
    notes = nextNotes;
    publish();
  }

  function getStatus(key: string): ItemStatus | undefined {
    return statuses[key];
  }

  function getNote(key: string): string | undefined {
    return notes[key];
  }

  function nextOpen(afterKey?: string | null): string | null {
    const candidates = snapshot.items.filter(
      (item) => !isResolvedStatus(statuses[item.key] ?? "open"),
    );
    if (candidates.length === 0) return null;
    if (afterKey === undefined || afterKey === null) return candidates[0]?.key ?? null;
    const currentIndex = snapshot.items.findIndex((item) => item.key === afterKey);
    if (currentIndex < 0) return candidates[0]?.key ?? null;
    const ordered = [
      ...snapshot.items.slice(currentIndex + 1),
      ...snapshot.items.slice(0, currentIndex + 1),
    ];
    const found = ordered.find((item) => !isResolvedStatus(statuses[item.key] ?? "open"));
    return found?.key ?? candidates[0]?.key ?? null;
  }

  function filterItems(filters?: WorkspaceFilters): ReviewItem[] {
    return snapshot.items.filter((item) =>
      matchesFilters(item, statuses[item.key] ?? "open", filters),
    );
  }

  function counts(): WorkspaceCounts {
    return snapshot.counts;
  }

  function subscribe(listener: () => void): () => void {
    if (disposed) return () => undefined;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (progressTimer !== null) {
      clearTimeout(progressTimer);
      progressTimer = null;
    }
    pendingProgress = {};
    listeners.clear();
    renameListeners.clear();
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => snapshot,
    setItems,
    setStatus,
    settle,
    subscribeRenames: (listener) => {
      renameListeners.add(listener);
      return () => {
        renameListeners.delete(listener);
      };
    },
    clear,
    getStatus,
    getNote,
    nextOpen,
    filterItems,
    counts,
    setProgress,
    dispose,
  };
}
