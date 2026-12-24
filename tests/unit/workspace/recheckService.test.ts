import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsistencyIssue } from "../../../src/analysis/consistency/contracts/report";
import { recheckStatements } from "../../../src/taskpane/workspace/services/recheckService";

const mocks = vi.hoisted(() => ({ snapshot: vi.fn() }));

vi.mock("../../../src/word/documentReader", () => ({ getStructuredSnapshot: mocks.snapshot }));

beforeEach(() => vi.resetAllMocks());

const issue = {
  checkId: "C2",
  evidence: { left: "The works took 14 weeks.", right: "The summary says it took 12 weeks." },
} as ConsistencyIssue;

describe("re-checking a reported difference", () => {
  it("reads the live document and compares it", async () => {
    mocks.snapshot.mockResolvedValue({
      analysisText: "The works took 14 weeks. The summary says it took 14 weeks.",
    });
    await expect(recheckStatements(issue)).resolves.toBe("resolved");
  });

  it("treats an unreadable document as an error, not as fixed", async () => {
    mocks.snapshot.mockRejectedValue(new Error("unreadable"));
    await expect(recheckStatements(issue)).rejects.toThrow("unreadable");
  });
});
