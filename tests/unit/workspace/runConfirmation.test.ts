import { describe, expect, it } from "vitest";
import {
  mintRunConfirmation,
  type RunConfirmationInput,
} from "../../../src/taskpane/workspace/runConfirmation";

const INPUT: RunConfirmationInput = {
  runId: "run-1",
  revision: "rev-hash",
  provider: "openrouter",
  model: "gpt-test",
  scopeHash: "scope-hash",
  engines: ["substance"],
};

describe("mintRunConfirmation", () => {
  it("returns a frozen opaque object carrying exactly the confirmation scope", () => {
    const confirmation = mintRunConfirmation(INPUT);

    expect(confirmation.runId).toBe("run-1");
    expect(confirmation.revision).toBe("rev-hash");
    expect(confirmation.provider).toBe("openrouter");
    expect(confirmation.model).toBe("gpt-test");
    expect(confirmation.scopeHash).toBe("scope-hash");
    expect(Object.isFrozen(confirmation)).toBe(true);
    // The brand is non-enumerable, so spreading or serialising the object does
    // not carry a reusable confirmation.
    expect(Object.keys(confirmation).sort()).toEqual([
      "engines",
      "model",
      "provider",
      "revision",
      "runId",
      "scopeHash",
    ]);
  });

  it("accepts a numeric run id and an empty provider-default model", () => {
    const confirmation = mintRunConfirmation({ ...INPUT, runId: 7, model: "" });

    expect(confirmation.runId).toBe(7);
    expect(confirmation.model).toBe("");
  });

  it("rejects blank scope fields", () => {
    expect(() => mintRunConfirmation({ ...INPUT, revision: " " })).toThrow();
    expect(() => mintRunConfirmation({ ...INPUT, provider: "" })).toThrow();
    expect(() => mintRunConfirmation({ ...INPUT, scopeHash: "" })).toThrow();
    expect(() => mintRunConfirmation({ ...INPUT, runId: "" })).toThrow();
    expect(() => mintRunConfirmation({ ...INPUT, runId: -1 })).toThrow();
  });
});
