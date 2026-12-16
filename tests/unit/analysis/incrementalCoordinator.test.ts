import { describe, expect, it } from "vitest";
import { createRunId } from "../../../src/analysis/incrementalCoordinator";

describe("createRunId", () => {
  it("returns a valid UUID and document version", () => {
    const result = createRunId("doc-v1");
    expect(result.runId).toBeTruthy();
    expect(result.documentVersion).toBe("doc-v1");
  });
});
