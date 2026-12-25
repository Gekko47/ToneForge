/** Whether tracked editing is on, and the one control that turns it on. */
import { useState } from "react";
import { isTrackedEditingEnabled } from "../../reformat";
import { enableTrackedEditing } from "../settings/enableTrackedEditing";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";

export function useTrackedEditingSwitch() {
  const [, setTick] = useState(0);
  const [trackedProblem, setTrackedProblem] = useState<string | null>(null);
  const trackedOn = isTrackedEditingEnabled();
  useShellAnnouncementOnChange(trackedProblem);
  function turnOnTracked(): void {
    void enableTrackedEditing().then((result) => {
      setTrackedProblem(result.enabled ? null : result.message);
      setTick((tick) => tick + 1);
    });
  }
  const trackedOff = trackedOn ? undefined : { onTurnOn: turnOnTracked, problem: trackedProblem };
  return { trackedOn, trackedProblem, turnOnTracked, trackedOff };
}
