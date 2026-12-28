/** The part of a shared-runtime Word that opens and closes the pane. */
export interface PaneHost {
  close(): void;
  open(): void;
}

/** Install it; `Office.addin` is absent until then, as on a host without a shared runtime. */
export function installPaneHost(): PaneHost {
  const handlers = new Set<(message: { visibilityMode: string }) => void>();
  const tell = (visibilityMode: string): void =>
    handlers.forEach((handler) => handler({ visibilityMode }));
  (globalThis as { Office?: unknown }).Office = {
    addin: {
      onVisibilityModeChanged: async (handler: (message: { visibilityMode: string }) => void) => {
        handlers.add(handler);
        return async () => void handlers.delete(handler);
      },
      hide: async () => tell("Hidden"),
      showAsTaskpane: async () => tell("Taskpane"),
    },
  };
  return { close: () => tell("Hidden"), open: () => tell("Taskpane") };
}

export function removePaneHost(): void {
  delete (globalThis as { Office?: unknown }).Office;
}
