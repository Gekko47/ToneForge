/** What the combined Send hands each engine's controller, and what it gets back. */
import type { getStructuredSnapshot } from "../../word/documentReader";
import type { generalProviderFromState } from "../settings/providerComposition";
import type { RunConfirmation } from "./runConfirmation";

type Provider = ReturnType<typeof generalProviderFromState>;

export interface RunExecution {
  readonly signal: AbortSignal;
  /** Already wrapped by the shared call scheduler. */
  readonly providers: { readonly general?: Provider; readonly decision?: Provider };
  /** Read once at Send, so every engine reviews the same document. */
  readonly snapshot: Awaited<ReturnType<typeof getStructuredSnapshot>>;
  readonly confirmation: RunConfirmation;
}

export type RunOutcome<Report> =
  | { readonly status: "complete"; readonly report: Report }
  | { readonly status: "cancelled" }
  | { readonly status: "failed"; readonly reason: string };

/** Cancelling the combined run cancels the engine's own controller. */
export function followAbort(source: AbortSignal | undefined, target: AbortController): void {
  if (source === undefined) return;
  if (source.aborted) target.abort();
  else source.addEventListener("abort", () => target.abort(), { once: true });
}
