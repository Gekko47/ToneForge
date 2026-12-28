import React from "react";
import { loadState, saveState, type PersistedState } from "../../core/state/index";
import { LlmConnectionSettings } from "../components/LlmConnectionSettings";

export default function LlmSettings(): React.ReactNode {
  const [state, setState] = React.useState<PersistedState>(() => loadState());

  function handleStateChange(next: PersistedState): void {
    setState(next);
    saveState(next);
  }

  return (
    <div data-page="llm-settings">
      <LlmConnectionSettings state={state} onStateChange={handleStateChange} />
    </div>
  );
}
