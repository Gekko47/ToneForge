/** Which tracked changes may be taken back. The Word here is a double, not evidence of Word. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { newlyTracked, readTrackedList, rejectWritten } from "../../../src/word/takeBack";

const change = (text: string, type = "Added", author = "A. Writer") => ({
  author,
  type,
  text,
  date: new Date("2026-12-27T19:48:00Z"),
  reject: vi.fn(),
});
const host = (items: unknown[] | undefined) =>
  vi.stubGlobal("Word", {
    run: (work: (context: unknown) => Promise<unknown>) =>
      work({
        document: {
          body:
            items === undefined
              ? {}
              : { getTrackedChanges: () => ({ load: () => undefined, items }) },
        },
        sync: () => Promise.resolve(),
      }),
  });

describe("finding what was just written", () => {
  it("picks out the new changes wherever they stand", () => {
    expect(newlyTracked(["a", "b"], ["x", "a", "y", "b"])).toEqual([0, 2]);
  });
  it.each([
    ["nothing was added", ["a"], ["a"]],
    ["one reads like a change that was there", ["a"], ["a", "a", "x"]],
    ["an older change has gone too", ["a", "b"], ["b", "x", "y"]],
  ])("is not sure when %s", (_when, before, after) => {
    expect(newlyTracked(before, after)).toBeNull();
  });
});

describe("taking changes back in Word", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects ours and leaves the others", async () => {
    const [theirs, added, removed] = [
      change("theirs"),
      change("organised"),
      change("organized", "Deleted"),
    ];
    host([added, theirs, removed]);
    const after = await readTrackedList();
    expect(await rejectWritten(after ?? [], [0, 2])).toBe(true);
    expect(added.reject).toHaveBeenCalledOnce();
    expect(removed.reject).toHaveBeenCalledOnce();
    expect(theirs.reject).not.toHaveBeenCalled();
  });

  it("rejects nothing once the list is different", async () => {
    const ours = change("organised");
    host([ours]);
    const after = (await readTrackedList()) ?? [];
    host([ours, change("a later edit")]);
    expect(await rejectWritten(after, [0])).toBe(false);
    expect(ours.reject).not.toHaveBeenCalled();
  });

  it("offers nothing where Word cannot list its changes", async () => {
    host(undefined);
    expect(await readTrackedList()).toBeNull();
    expect(await rejectWritten([], [])).toBe(false);
  });
});
