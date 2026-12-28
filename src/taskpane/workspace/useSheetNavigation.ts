/**
 * Which sheet is open, the last decision's result, and where focus and scroll
 * go (findings UX §4.2, §5.3). After a successful decision the sheet advances.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useOptionalShellAnnouncement, useShellAnnouncer } from "../shell/announcementContext";
import type { ListSheetKind } from "./components/ListSheets";
import type { Outcome, ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import type { ReviewItem } from "./reviewItem";
import { isResolvedStatus } from "./statuses";
import { isMinor, orderItems } from "./words";

export interface SheetNavigation {
  sheet: ListSheetKind | null;
  openKey: string | null;
  outcome: Outcome | null;
  report: ReportOutcome;
  open: (key: string) => void;
  openSheet: (kind: ListSheetKind) => void;
  /** Leave the finding, or the list sheet, keeping scroll and focus. */
  back: () => void;
  /** The open items around the open one, in list order. */
  neighbours: { position: number; count: number; previous?: string; next?: string };
  undo: (key: string) => void;
  /** Close without asking: the page now shows something else. */
  dismiss: () => void;
  /** Wording that leaving would lose. */
  setDirty: (dirty: boolean) => void;
  /** Set while the sheet is asking whether to leave. */
  discard: { onDiscard: () => void; onKeep: () => void } | undefined;
  /** Scrolls with the list; its position is restored on return. */
  rootRef: (element: HTMLDivElement | null) => void;
}

export interface SheetNavigationOptions {
  store: WorkspaceStore;
  /** Every item of the current lens, resolved ones included. */
  items: readonly ReviewItem[];
  /** Close whatever the open finding had open. */
  onLeave: () => void;
}

function scrollerOf(element: HTMLElement | null): Element | null {
  let current = element?.parentElement ?? null;
  while (current !== null && current.scrollHeight <= current.clientHeight) {
    current = current.parentElement;
  }
  return current ?? document.scrollingElement ?? null;
}

export function useSheetNavigation({
  store,
  items,
  onLeave,
}: SheetNavigationOptions): SheetNavigation {
  const [sheet, setSheet] = useState<ListSheetKind | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [undone, setUndone] = useState<{ key: string; turn: number } | null>(null);
  const dirty = useRef(false);
  const root = useRef<HTMLDivElement | null>(null);
  const restore = useRef<{ scroll: number; row: string | null; from: HTMLElement | null } | null>(
    null,
  );
  const announce = useShellAnnouncer();
  const silence = useOptionalShellAnnouncement()?.clear;
  const live = useRef({ items, openKey, sheet, onLeave });
  live.current = { items, openKey, sheet, onLeave };

  /* A re-scan can move the open finding to a new key; follow it. */
  useEffect(
    () =>
      store.subscribeRenames((renames) => {
        const follow = (key: string): string => renames.get(key) ?? key;
        setOpenKey((current) => (current === null ? null : follow(current)));
        setOutcome((current) =>
          current === null ? null : { ...current, key: follow(current.key) },
        );
        const saved = restore.current;
        if (saved?.row != null) restore.current = { ...saved, row: follow(saved.row) };
      }),
    [store],
  );

  /* The list this finding was opened from: minor differences, or the rest. */
  const sequence = useCallback((key: string): ReviewItem[] => {
    const all = orderItems(live.current.items);
    const current = all.find((item) => item.key === key);
    if (current === undefined) return all;
    return live.current.sheet === "minor" ? all.filter(isMinor) : all;
  }, []);

  const openItems = useCallback(
    (key: string): ReviewItem[] => {
      const { statuses } = store.getSnapshot();
      return sequence(key).filter(
        (item) => item.key === key || !isResolvedStatus(statuses[item.key] ?? "open"),
      );
    },
    [sequence, store],
  );

  const rememberList = useCallback((row: string | null): void => {
    const from =
      row === null && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restore.current = { scroll: scrollerOf(root.current)?.scrollTop ?? 0, row, from };
  }, []);

  /* Run now, or ask first when wording would be lost. */
  const leave = useCallback((action: () => void): void => {
    const go = (): void => {
      dirty.current = false;
      setLeaving(null);
      // A refusal belongs to the finding being left.
      setOutcome((current) => (current?.refused === true ? null : current));
      live.current.onLeave();
      action();
    };
    if (dirty.current) setLeaving(() => go);
    else go();
  }, []);

  const open = useCallback(
    (key: string): void => {
      // From a list sheet, the way back is already remembered.
      if (live.current.openKey === null && live.current.sheet === null) rememberList(key);
      leave(() => setOpenKey(key));
    },
    [leave, rememberList],
  );

  const openSheet = useCallback(
    (kind: ListSheetKind): void => {
      rememberList(null);
      leave(() => {
        setOpenKey(null);
        setSheet(kind);
      });
    },
    [leave, rememberList],
  );

  const back = useCallback((): void => {
    leave(() => {
      if (live.current.openKey !== null) setOpenKey(null);
      else setSheet(null);
    });
  }, [leave]);

  const dismiss = useCallback((): void => {
    restore.current = null;
    leave(() => {
      setOpenKey(null);
      setSheet(null);
    });
  }, [leave]);

  /* Back on the list: same scroll position, focus on the row or its successor. */
  useEffect(() => {
    const saved = restore.current;
    if (openKey !== null || sheet !== null || saved === null) return;
    restore.current = null;
    const scroller = scrollerOf(root.current);
    if (scroller !== null) scroller.scrollTop = saved.scroll;
    const rows = [...(root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const order = orderItems(live.current.items).map((item) => item.key);
    const from = saved.row === null ? -1 : order.indexOf(saved.row);
    if (saved.from?.isConnected === true) {
      saved.from.focus();
      return;
    }
    const target =
      rows.find((row) => row.dataset["row"] === saved.row) ??
      rows.find((row) => order.indexOf(row.dataset["row"] ?? "") > from) ??
      rows[0];
    target?.querySelector("button")?.focus();
  }, [openKey, sheet]);

  const report = useCallback<ReportOutcome>(
    (next) => {
      if (next === null) {
        setOutcome((current) => (current?.refused === true ? null : current));
        return;
      }
      setOutcome(next);
      // A refusal is an alert on screen; speaking it again would repeat it. What
      // was last said is about an earlier decision, so it goes.
      if (next.refused === true) silence?.();
      else announce(next.text);
      if (next.refused === true || live.current.openKey !== next.key) return;
      const candidates = openItems(next.key);
      const at = candidates.findIndex((item) => item.key === next.key);
      const rest = [...candidates.slice(at + 1), ...candidates.slice(0, Math.max(at, 0))];
      const following = rest.find((item) => item.key !== next.key);
      dirty.current = false;
      live.current.onLeave();
      setOpenKey(following?.key ?? null);
    },
    [announce, silence, openItems],
  );

  const undo = useCallback(
    (key: string): void => {
      store.setStatus(key, "open");
      setOutcome(null);
      announce("Undone.");
      if (live.current.openKey !== null) leave(() => setOpenKey(key));
      setUndone((current) => ({ key, turn: (current?.turn ?? 0) + 1 }));
    },
    [announce, leave, store],
  );

  /* The Undo button has gone, so focus moves to what was undone. */
  useEffect(() => {
    if (undone === null || document.activeElement !== document.body) return;
    const rows = [...(root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const row = rows.find((entry) => entry.dataset["row"] === undone.key) ?? rows[0];
    const heading = document.querySelector<HTMLElement>("[data-sheet] h2");
    (heading ?? row?.querySelector("button"))?.focus();
  }, [undone]);

  const around = openKey === null ? [] : openItems(openKey);
  const position = around.findIndex((item) => item.key === openKey);
  const previous = position > 0 ? around[position - 1]?.key : undefined;
  const following = position >= 0 ? around[position + 1]?.key : undefined;

  return {
    sheet,
    openKey,
    outcome,
    report,
    open,
    openSheet,
    back,
    dismiss,
    neighbours: {
      position,
      count: around.length,
      ...(previous === undefined ? {} : { previous }),
      ...(following === undefined ? {} : { next: following }),
    },
    undo,
    setDirty: useCallback((value: boolean) => {
      dirty.current = value;
    }, []),
    discard: leaving === null ? undefined : { onDiscard: leaving, onKeep: () => setLeaving(null) },
    rootRef: useCallback((element: HTMLDivElement | null) => {
      root.current = element;
    }, []),
  };
}

/** Another lens: an open finding or list sheet from elsewhere does not stay. */
export function useCloseOnLensChange(
  lens: "all" | ReviewItem["engine"],
  items: readonly ReviewItem[],
  navigation: SheetNavigation,
): void {
  const shown = useRef(lens);
  useEffect(() => {
    if (shown.current === lens) return;
    shown.current = lens;
    const engine = items.find((item) => item.key === navigation.openKey)?.engine;
    if (navigation.sheet === null && (engine === undefined || lens === "all" || engine === lens)) {
      return;
    }
    navigation.dismiss();
  });
}
