/**
 * The host double refuses what Word refuses: a member outside its requirement set, and
 * a read of something never loaded. It is still a double, not Word.
 */
import { describe, expect, it, vi } from "vitest";
import { attachOfficeLoad } from "../../fixtures/officeLoad";
import { numberingFields, readNumbering, unreadNumbering } from "../../../src/word/numberingReader";

/** A `load` that takes one argument, as Word's does, and notes what was asked for. */
const asked: string[] = [];
const loadable = <T extends object>(target: T) =>
  attachOfficeLoad(target, (property) => asked.push(property));

type Sets = Readonly<Record<string, boolean>>;

function host(options: {
  sets?: Sets;
  fields?: unknown;
  bookmarks?: Record<string, unknown>;
  failAt?: number;
}) {
  const sets = options.sets ?? { "1.3": true, "1.4": true };
  let calls = 0;
  const context = {
    requirements: {
      isSetSupported: (set: string, version: string) => set === "WordApi" && sets[version] === true,
    },
    document: {
      body: { fields: options.fields },
      getBookmarkRangeOrNullObject: (name: string) =>
        options.bookmarks?.[name] ?? loadable({ isNullObject: true }),
    },
    sync: vi.fn(async () => {
      calls += 1;
      if (calls === options.failAt) throw new Error("GeneralException");
    }),
  };
  return context as unknown as Office.Context & { sync: ReturnType<typeof vi.fn> };
}

const numbered = (label: string, id: string, listId = 3) =>
  loadable({
    uniqueLocalId: id,
    listItemOrNullObject: { listString: label, level: 1 },
    listOrNullObject: { id: listId },
  });

const plain = (id: string) =>
  loadable({
    uniqueLocalId: id,
    listItemOrNullObject: { isNullObject: true },
    listOrNullObject: { isNullObject: true },
  });

const noFields = loadable({ items: [] });

describe("reading the numbers Word shows", () => {
  it("gives each paragraph its number, level and list, in one request", async () => {
    const context = host({ fields: noFields });
    const read = await readNumbering(context, [numbered("4.12", "a"), plain("b")]);

    expect(read.numbering).toEqual([{ label: "4.12", level: 1, listId: 3 }, null]);
    expect(unreadNumbering(read)).toEqual([]);
    expect(numberingFields(read, 0)).toEqual({
      numbering: { label: "4.12", level: 1, listId: 3 },
    });
    expect(numberingFields(read, 1)).toEqual({});
    expect(read.syncs).toBe(2);
  });

  it("asks for nothing and says so when the requirement sets are missing", async () => {
    const context = host({ sets: {}, fields: noFields });
    const paragraph = numbered("4.12", "a");
    asked.length = 0;
    const read = await readNumbering(context, [paragraph]);

    expect(asked).toEqual([]);
    expect(context.sync).not.toHaveBeenCalled();
    expect(unreadNumbering(read)).toEqual(["numbering", "crossReferences"]);
  });

  it("still reads cross-references when the numbers are refused", async () => {
    const read = await readNumbering(host({ fields: noFields, failAt: 1 }), [numbered("1", "a")]);

    expect(unreadNumbering(read)).toEqual(["numbering"]);
    expect(read.syncs).toBe(1);
  });
});

describe("reading cross-references", () => {
  const field = (code: string, shown: string, from: string) => ({
    code,
    result: {
      text: shown,
      paragraphs: { getFirst: () => loadable({ uniqueLocalId: from }) },
    },
  });
  const target = (text: string, label: string | null) =>
    loadable({
      text,
      paragraphs: { getFirst: () => (label === null ? plain("t") : numbered(label, "t")) },
    });

  it("pairs what a field shows with what its target is now", async () => {
    const read = await readNumbering(
      host({
        fields: loadable({
          items: [
            field(" REF _Ref1 \\r \\h ", "4.11", "b"),
            field(" REF _Ref2 \\h ", "Figure 2", "b"),
            field(" REF _Ref1 \\p \\h ", "above", "b"),
            field(" REF _Gone \\r ", "9.9", "b"),
            field(" PAGE ", "3", "b"),
          ],
        }),
        bookmarks: {
          _Ref1: target("The delay began.", "4.12"),
          _Ref2: target("Figure 3", null),
        },
      }),
      [plain("a"), plain("b")],
    );

    expect(read.crossReferences?.get(1)).toEqual([
      { shown: "4.11", current: "4.12" },
      { shown: "Figure 2", current: "Figure 3" },
    ]);
    expect(read.crossReferences?.has(0)).toBe(false);
  });

  it("reports a refusal as unread and keeps the numbers", async () => {
    const read = await readNumbering(host({ fields: noFields, failAt: 2 }), [numbered("1", "a")]);

    expect(read.numbering).not.toBeNull();
    expect(unreadNumbering(read)).toEqual(["crossReferences"]);
  });
});
