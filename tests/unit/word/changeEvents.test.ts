/**
 * Word can accept the cursor subscription and never fire it (ADR-0201), so edits are
 * also heard through the paragraph events.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForChanges } from "../../../src/word/changeEvents";

type Handler = () => Promise<void>;

function installWord(options: { version16?: boolean; refuse?: boolean } = {}) {
  const handlers = new Set<Handler>();
  const sync = vi.fn(() => (options.refuse ? Promise.reject(new Error("no")) : Promise.resolve()));
  const paragraphEvent = () => ({
    add: (handler: Handler) => {
      handlers.add(handler);
      return { remove: () => handlers.delete(handler), context: { sync } };
    },
  });
  // As seen in Word for Windows: accepted, then silent.
  const addHandlerAsync = vi.fn();
  const removeHandlerAsync = vi.fn();
  const run = vi.fn((work: (context: unknown) => Promise<unknown>) =>
    work({
      document: {
        onParagraphChanged: paragraphEvent(),
        onParagraphAdded: paragraphEvent(),
        onParagraphDeleted: paragraphEvent(),
      },
      sync,
    }),
  );
  vi.stubGlobal("Office", {
    AsyncResultStatus: { Succeeded: 0, Failed: 1 },
    context: {
      document: { addHandlerAsync, removeHandlerAsync },
      requirements: { isSetSupported: () => options.version16 !== false },
    },
  });
  vi.stubGlobal("Word", { run });
  return { handlers, addHandlerAsync, removeHandlerAsync, run };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("hearing that the document changed", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it("hears an edit when Word never sends the cursor event", async () => {
    const word = installWord();
    const heard = vi.fn();
    listenForChanges(heard);
    await settle();

    await Promise.all([...word.handlers].map((handler) => handler()));
    expect(heard).toHaveBeenCalled();
  });

  it("stops hearing, and removes both subscriptions", async () => {
    const word = installWord();
    const heard = vi.fn();
    const stop = listenForChanges(heard);
    await settle();
    const [handler] = [...word.handlers];
    stop();

    await handler?.();
    expect(heard).not.toHaveBeenCalled();
    expect(word.handlers.size).toBe(0);
    expect(word.removeHandlerAsync).toHaveBeenCalledOnce();
  });

  it("removes a subscription that completes after it was stopped", async () => {
    const word = installWord();
    listenForChanges(vi.fn())();
    await settle();
    expect(word.handlers.size).toBe(0);
  });

  it("keeps the cursor event alone on an older Word", () => {
    const word = installWord({ version16: false });
    listenForChanges(vi.fn());
    expect(word.addHandlerAsync).toHaveBeenCalledOnce();
    expect(word.run).not.toHaveBeenCalled();
  });

  it("survives Word refusing the paragraph events", async () => {
    installWord({ refuse: true });
    const stop = listenForChanges(vi.fn());
    await settle();
    expect(stop).not.toThrow();
  });
});
