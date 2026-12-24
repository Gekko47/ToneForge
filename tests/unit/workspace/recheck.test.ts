import { describe, expect, it, vi } from "vitest";
import { changedBlockIds } from "../../../src/taskpane/workspace/recheck/changedBlocks";
import { coordinateRecheck } from "../../../src/taskpane/workspace/recheck/recheckCoordinator";
import { grantCovers } from "../../../src/taskpane/workspace/recheck/sessionGrant";
import { buildStructure } from "../../../src/analysis/structure";
import { makeStructureFixture } from "../../helpers/structureFixture";

const grant = { documentId: "d", provider: "p", model: "m" };

describe("re-check coordination", () => {
  it("finds edited blocks only", () => {
    const build = (second: string) =>
      buildStructure(
        makeStructureFixture([
          { nodeId: "a", type: "paragraph", text: "Same." },
          { nodeId: "b", type: "paragraph", text: second },
        ]),
      ).blocks;
    expect([...changedBlockIds(build("Before."), build("After."))]).toEqual(["b"]);
  });

  it("runs only under a grant for the same document, provider and model", async () => {
    expect(grantCovers(null, grant)).toBe(false);
    expect(grantCovers(grant, { ...grant, model: "other" })).toBe(false);
    const run = vi.fn(async () => 1);
    await expect(
      coordinateRecheck({ grant, request: grant, consentGranted: false, run }),
    ).resolves.toMatchObject({ status: "needs-send" });
    expect(run).not.toHaveBeenCalled();
    await expect(
      coordinateRecheck({ grant, request: grant, consentGranted: true, run }),
    ).resolves.toEqual({ status: "ran", result: 1 });
  });
});
