import { describe, expect, it, afterEach, vi } from "vitest";
import { getFormattingSnapshot } from "../../../src/word/formattingReader";
import { logger } from "../../../src/shared/utils/logger";

function setOffice(office: unknown): void {
  (globalThis as unknown as { Office?: unknown }).Office = office;
}

// Restore the default Office mock from tests/setup.ts after each test.
afterEach(() => {
  setOffice({
    run: <T>(func: (context: unknown) => Promise<T>): Promise<T> =>
      func({
        document: {
          body: {
            text: "",
            load: () => undefined,
            paragraphs: { load: () => undefined, items: [] },
          },
        },
        sync: () => Promise.resolve(),
      }),
  });
});

describe("getFormattingSnapshot", () => {
  it("returns an empty snapshot when Office is unavailable", async () => {
    setOffice(undefined);
    const snapshot = await getFormattingSnapshot();
    expect(snapshot).toMatchObject({
      id: "unavailable",
      text: "",
      paragraphs: [],
    });
    expect(snapshot.paragraphs).toEqual([]);
  });

  it("returns a snapshot with paragraph DTOs when the host provides them", async () => {
    let paragraphsLoadCalled = false;
    const run = async (func: (context: unknown) => Promise<unknown>): Promise<unknown> =>
      func({
        document: {
          id: "doc-1",
          body: {
            text: "Hello world.\n\nSecond paragraph.",
            load: () => undefined,
            paragraphs: {
              load: (property: string) => {
                if (property === "items") paragraphsLoadCalled = true;
                return undefined;
              },
              items: [
                {
                  text: "Hello world.",
                  style: { name: "Normal" },
                  alignment: "Centered",
                  format: { alignment: "left" },
                  font: { name: "Calibri", size: 11, color: "#000000" },
                  load: () => undefined,
                },
                {
                  text: "Second paragraph.",
                  style: { name: "Heading 1" },
                  format: { alignment: "center" },
                  font: { name: "Calibri", size: 24, color: "#000000", bold: true },
                  load: () => undefined,
                },
              ],
            },
          },
        },
        sync: () => Promise.resolve(),
      });
    setOffice({ run });
    const snapshot = await getFormattingSnapshot();
    expect(snapshot.id).toBe("doc-1");
    expect(paragraphsLoadCalled).toBe(true);
    expect(snapshot.paragraphs).toHaveLength(2);
    expect(snapshot.paragraphs[0]).toMatchObject({
      index: 0,
      text: "Hello world.",
      styleName: "Normal",
      alignment: "center",
      fontName: "Calibri",
      fontSize: 11,
      fontColor: "#000000",
      bold: null,
      provenance: {
        alignment: "unknown",
        lineSpacing: "unknown",
        spaceAfter: "unknown",
        spaceBefore: "unknown",
        listLevel: "unknown",
        fontName: "unknown",
        fontSize: "unknown",
        fontColor: "unknown",
        bold: "unknown",
        italic: "unknown",
        underline: "unknown",
      },
    });
    expect(snapshot.paragraphs[1]).toMatchObject({
      index: 1,
      text: "Second paragraph.",
      styleName: "Heading 1",
      alignment: "center",
      fontSize: 24,
      bold: true,
    });
    expect(snapshot.hash).toMatch(/^[0-9a-f]{8}$/);
  });

  it("reports unread style as empty rather than fabricating Normal", async () => {
    const run = async (func: (context: unknown) => Promise<unknown>): Promise<unknown> =>
      func({
        document: {
          body: {
            text: "Only text.",
            load: () => undefined,
            paragraphs: {
              load: () => undefined,
              items: [{ text: "Only text.", load: () => undefined }],
            },
          },
        },
        sync: () => Promise.resolve(),
      });
    setOffice({ run });
    const snapshot = await getFormattingSnapshot();
    expect(snapshot.paragraphs).toHaveLength(1);
    expect(snapshot.paragraphs[0]).toMatchObject({
      index: 0,
      text: "Only text.",
      styleName: "",
      alignment: null,
      fontName: null,
      fontSize: null,
      bold: null,
    });
  });

  it("logs a host read failure instead of silently returning unavailable", async () => {
    const warn = vi.spyOn(logger, "warn");
    const run = async (): Promise<unknown> => {
      throw new Error("host refused");
    };
    setOffice({ run });
    const snapshot = await getFormattingSnapshot();
    expect(snapshot.id).toBe("unavailable");
    expect(snapshot.coverage?.unsupported).toContain("officeRuntime");
    expect(warn).toHaveBeenCalledWith(
      "Formatting snapshot could not be read",
      expect.objectContaining({ errorMessage: "host refused" }),
    );
  });

  it("loads nested font paths explicitly and listItem only for list paragraphs", async () => {
    const paragraphLoaded = new Set<string>();
    const styleLoaded = new Set<string>();
    const requested: string[] = [];
    const fontChild = (loaded: Set<string>) => ({
      get name() {
        if (!loaded.has("font/name")) throw new Error("PropertyNotLoaded font/name");
        return "Calibri";
      },
      get size() {
        if (!loaded.has("font/size")) throw new Error("PropertyNotLoaded font/size");
        return 11;
      },
      get color() {
        if (!loaded.has("font/color")) throw new Error("PropertyNotLoaded font/color");
        return "#000000";
      },
      get bold() {
        if (!loaded.has("font/bold")) throw new Error("PropertyNotLoaded font/bold");
        return false;
      },
      get italic() {
        if (!loaded.has("font/italic")) throw new Error("PropertyNotLoaded font/italic");
        return false;
      },
      get underline() {
        if (!loaded.has("font/underline")) throw new Error("PropertyNotLoaded font/underline");
        return false;
      },
    });
    const listItemFont = fontChild(paragraphLoaded);
    const styleFont = fontChild(styleLoaded);
    let listItemLoaded = false;
    const paragraph = {
      text: "A list item",
      style: "List Paragraph",
      styleBuiltIn: "ListParagraph",
      uniqueLocalId: "p-1",
      isListItem: true,
      alignment: "left",
      lineSpacing: 12,
      spaceAfter: 8,
      spaceBefore: 0,
      load(properties: string | string[]) {
        (Array.isArray(properties) ? properties : [properties]).forEach((property) => {
          requested.push(property);
          paragraphLoaded.add(property);
          if (property === "listItem") listItemLoaded = true;
        });
        return paragraph;
      },
      get font() {
        return listItemFont;
      },
      get listItem() {
        if (!listItemLoaded) throw new Error("PropertyNotLoaded listItem");
        return { level: 1 };
      },
    };
    const style = {
      name: "List Paragraph",
      nameLocal: "List Paragraph",
      load(properties: string | string[]) {
        (Array.isArray(properties) ? properties : [properties]).forEach((property) => {
          requested.push(`style:${property}`);
          styleLoaded.add(property);
        });
        return style;
      },
      get font() {
        return styleFont;
      },
    };
    const run = async (func: (context: unknown) => Promise<unknown>): Promise<unknown> =>
      func({
        document: {
          id: "doc-1",
          body: {
            text: "A list item",
            load: () => undefined,
            paragraphs: { load: () => undefined, items: [paragraph] },
          },
          styles: { load: () => undefined, items: [style] },
        },
        sync: () => Promise.resolve(),
      });
    setOffice({ run });

    const snapshot = await getFormattingSnapshot();

    expect(snapshot.paragraphs[0]).toMatchObject({
      styleName: "List Paragraph",
      listLevel: 1,
      fontName: "Calibri",
      fontSize: 11,
    });
    expect(requested).toEqual(
      expect.arrayContaining([
        "font/name",
        "font/size",
        "font/color",
        "font/bold",
        "font/italic",
        "font/underline",
        "listItem",
        "style:font/name",
      ]),
    );
  });

  it("is read-only and never calls insertText or insertBreak", async () => {
    let insertTextCalled = false;
    let insertBreakCalled = false;
    const run = async (func: (context: unknown) => Promise<unknown>): Promise<unknown> =>
      func({
        document: {
          body: {
            text: "Safe text.",
            load: () => undefined,
            paragraphs: {
              load: () => undefined,
              items: [
                {
                  text: "Safe text.",
                  style: { name: "Normal" },
                  font: {},
                  load: () => undefined,
                  insertText: () => {
                    insertTextCalled = true;
                  },
                  insertBreak: () => {
                    insertBreakCalled = true;
                  },
                },
              ],
            },
          },
        },
        sync: () => Promise.resolve(),
      });
    setOffice({ run });
    await getFormattingSnapshot();
    expect(insertTextCalled).toBe(false);
    expect(insertBreakCalled).toBe(false);
  });

  it("respects maxChars and truncates text", async () => {
    const run = async (func: (context: unknown) => Promise<unknown>): Promise<unknown> =>
      func({
        document: {
          body: {
            text: "x".repeat(100),
            load: () => undefined,
            paragraphs: {
              load: () => undefined,
              items: [
                {
                  text: "x".repeat(100),
                  style: { name: "Normal" },
                  font: {},
                  load: () => undefined,
                },
              ],
            },
          },
        },
        sync: () => Promise.resolve(),
      });
    setOffice({ run });
    const snapshot = await getFormattingSnapshot({ maxChars: 10 });
    expect(snapshot.text.length).toBe(10);
    const firstPara = snapshot.paragraphs[0];
    expect(firstPara).toBeDefined();
    expect(firstPara?.text.length).toBe(100);
  });
});
