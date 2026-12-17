import React from "react";
import {
  Toast,
  ToastTitle,
  Toaster,
  useId,
  useToastController,
  type ToastIntent,
} from "@fluentui/react-components";
import { useShellAnnouncer } from "../../shell/announcementContext";

export interface ToasterHandle {
  /** Render this once, inside the provider, wherever the caller lives. */
  toaster: React.ReactNode;
  /** Announce a transient outcome; defaults to an informational toast. */
  notify: (message: string, intent?: ToastIntent) => void;
}

/**
 * The one transient-feedback path (spec §20, ADR-0133). Outcomes that do not
 * need a decision announce through a toast rather than a blocking dialog, and
 * the intent carries the severity so the toast is never colour-only.
 */
export function useToaster(): ToasterHandle {
  const toasterId = useId("toneforge-toaster");
  const { dispatchToast } = useToastController(toasterId);
  const announce = useShellAnnouncer();

  const notify = React.useCallback(
    (message: string, intent: ToastIntent = "info"): void => {
      dispatchToast(
        <Toast>
          <ToastTitle>{message}</ToastTitle>
        </Toast>,
        { intent },
      );
    },
    [dispatchToast],
  );

  /*
   * Supplying `announce` makes Fluent skip its own `AriaLive` renderer. Toast
   * narration goes through the pane's single shell live region (ADR-0062), and
   * an owner-scoped call is cancelled if the surface unmounts first.
   */
  const toaster = <Toaster toasterId={toasterId} position="bottom-end" announce={announce} />;

  return { toaster, notify };
}
