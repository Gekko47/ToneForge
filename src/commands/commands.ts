/**
 * Registers the functions the ribbon and context-menu buttons run.
 *
 * Loaded by the pane's own page (ADR-0193). Commands only open a page of the pane; they
 * never import the revision adapter or change the document.
 */

import { COMMAND_REGISTRY, type CommandEvent } from "./commandRegistry";
import {
  ToneForgeFindings,
  ToneForgeGovernancePolicy,
  ToneForgeProfile,
  ToneForgeReview,
  ToneForgeScan,
  ToneForgeSemantic,
  ToneForgeTroubleshooting,
} from "./commandHandlers";

export * from "./commandHandlers";
export { COMMAND_REGISTRY, duplicateNavigationTargets } from "./commandRegistry";
export type { CommandDefinition, CommandEvent, CommandHandler } from "./commandRegistry";

/*
 * The XML manifest calls each `<FunctionName>` as a global on this page, and a webpack
 * module's exports are not globals, so they are set here under the names it uses.
 */
Object.assign(globalThis, {
  ToneForgeScan,
  ToneForgeFindings,
  ToneForgeSemantic,
  ToneForgeReview,
  ToneForgeProfile,
  ToneForgeGovernancePolicy,
  ToneForgeTroubleshooting,
});

/** Associate every JSON executeFunction action with its registered handler. */
export function associateCommandActions(): void {
  const office = (
    globalThis as {
      Office?: {
        actions?: {
          associate: (id: string, handler: (event: CommandEvent) => Promise<void>) => void;
        };
      };
    }
  ).Office;
  if (!office?.actions) return;
  COMMAND_REGISTRY.forEach(({ id, handler }) => {
    office.actions?.associate(id, async (event) => {
      try {
        await handler();
      } finally {
        event.completed();
      }
    });
  });
}

const officeGlobal = (
  globalThis as unknown as {
    Office?: { onReady?: (callback: () => void) => void };
  }
).Office;
if (typeof officeGlobal?.onReady === "function") {
  officeGlobal.onReady(() => {
    associateCommandActions();
  });
}
