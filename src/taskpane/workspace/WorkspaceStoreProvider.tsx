/**
 * One workspace store and the lifted shell state for one mounted router (D9).
 *
 * The provider is mounted once above the no-profile/profile shell conditional,
 * so activating a profile swaps the shell without resetting the store or the
 * lifted consistency report. It imports no engine module: the store is the
 * workspace's own view-model store and the shell state is React state only.
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createWorkspaceStore, type WorkspaceStore } from "./queueStore";
import { isLocalTone } from "./reviewItem";
import { useWorkspaceShellState, type WorkspaceShellState } from "./useWorkspaceShellState";

export interface WorkspaceContextValue extends WorkspaceShellState {
  store: WorkspaceStore;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export interface WorkspaceStoreProviderProps {
  children: React.ReactNode;
}

export function WorkspaceStoreProvider({ children }: WorkspaceStoreProviderProps): React.ReactNode {
  // Lazy initialiser: exactly one store per mounted provider, never a module
  // singleton, so two panes (or two tests) cannot share queue state.
  const [store] = useState<WorkspaceStore>(() => createWorkspaceStore());
  const shell = useWorkspaceShellState();

  /*
   * Disposed a tick late. StrictMode runs this cleanup and then the effect again
   * on a provider that is staying, and `dispose` cannot be undone: disposing
   * straight away left every development pane with a queue that ignored
   * `setItems`, so it reported "0 findings" whatever the engines found.
   */
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => {
        if (!mounted.current) store.dispose();
      });
    };
  }, [store]);
  // Cleared results take their cards, and the excerpts on them, with them. What this
  // computer found needed no permission, so it stays.
  useEffect(() => {
    if (shell.toneResult === null) store.clear("tone", isLocalTone);
  }, [shell.toneResult, store]);

  const value = useMemo<WorkspaceContextValue>(() => ({ store, ...shell }), [store, shell]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

/** The one context both pane shells and the workspace route read. */
export function useWorkspaceContext(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (value === null) {
    throw new Error("useWorkspaceContext must be used inside WorkspaceStoreProvider");
  }
  return value;
}
