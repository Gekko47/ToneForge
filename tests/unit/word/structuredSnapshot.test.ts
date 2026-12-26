import { describe, expect, it, vi, afterEach } from "vitest";
import {
  getSelectedParagraphText,
  getStructuredSnapshot,
  resolveSourceRange,
} from "../../../src/word/documentReader";

function setWord(word: unknown) {
  (globalThis as unknown as { Word?: unknown }).Word = word;
}

describe("getStructuredSnapshot", () => {
  afterEach(() => {
    setWord({
      run: <T>(func: (context: unknown) => Promise<T>) =>
        func({
          document: {
            body: {
              text: "",
              load: vi.fn(),
              paragraphs: { load: vi.fn(), items: [] },
              getRange: vi.fn(() => ({
                text: "",
                insertText: vi.fn(),
                insertBreak: vi.fn(),
                insertParagraph: vi.fn(() => ({ format: {}, load: vi.fn() })),
                paragraphs: { load: vi.fn(), items: [] },
                font: { name: "", size: 0, color: "", load: vi.fn() },
                load: vi.fn(),
              })),
            },
            selection: {
              text: "",
              insertText: vi.fn(),
              insertBreak: vi.fn(),
              insertParagraph: vi.fn(() => ({ format: {}, load: vi.fn() })),
              paragraphs: { load: vi.fn(), items: [] },
              font: { name: "", size: 0, color: "", load: vi.fn() },
              load: vi.fn(),
            },
            getSelection: vi.fn(() => ({
              text: "",
              insertText: vi.fn(),
              insertBreak: vi.fn(),
              insertParagraph: vi.fn(() => ({ format: {}, load: vi.fn() })),
              paragraphs: { load: vi.fn(), items: [] },
              font: { name: "", size: 0, color: "", load: vi.fn() },
              load: vi.fn(),
            })),
            styles: { name: "", load: vi.fn(), items: [] },
          },
          host: { name: "Word", version: "16.0" },
          sync: vi.fn(),
        }),
      roamingSettings: {
        get: vi.fn(),
        set: vi.fn(),
        saveAsync: vi.fn((cb?: (result: unknown) => void) => {
          if (cb) cb(undefined);
        }),
      },
      InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
    });
  });

  it("returns the paragraph at the current insertion point", async () => {
    const paragraph = { text: "Current paragraph", load: vi.fn() };
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            getSelection: () => ({ paragraphs: { getFirst: () => paragraph } }),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });
    await expect(getSelectedParagraphText()).resolves.toBe("Current paragraph");
    expect(paragraph.load).toHaveBeenCalledWith("text");
  });

  it("returns a DocumentSnapshot with nodes", async () => {
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text: "First paragraph.\n\nSecond paragraph.",
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text: "First paragraph.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: 16 })),
                  },
                  {
                    text: "Second paragraph.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 18, end: 35 })),
                  },
                ],
              },
            },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    expect(snapshot.documentId).toBeTruthy();
    expect(snapshot.nodes.length).toBeGreaterThanOrEqual(2);
    expect(snapshot.structuralHash).toMatch(/^[0-9a-f]{8}$/);
    expect(snapshot.contentHash).toMatch(/^[0-9a-f]+$/);
  });

  it("creates heading nodes for heading text", async () => {
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text: "Heading 1: Introduction\n\nNormal paragraph.",
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text: "Heading 1: Introduction",
                    styleBuiltIn: "Heading 1",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: 21 })),
                  },
                  {
                    text: "Normal paragraph.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 23, end: 39 })),
                  },
                ],
              },
            },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    const headingNodes = snapshot.nodes.filter((n: { type: string }) => n.type === "heading");
    expect(headingNodes.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a body node", async () => {
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: { text: "Some text.", load: vi.fn() },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    const bodyNodes = snapshot.nodes.filter((n: { type: string }) => n.type === "body");
    expect(bodyNodes).toHaveLength(1);
  });

  it("all nodes have required fields", async () => {
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text: "Para one.\n\nPara two.",
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text: "Para one.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: 8 })),
                  },
                  {
                    text: "Para two.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 10, end: 18 })),
                  },
                ],
              },
            },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    for (const node of snapshot.nodes) {
      expect(node.nodeId).toBeTruthy();
      expect(node.type).toBeTruthy();
      expect(node.sourcePath).toBeTruthy();
      expect(node.editable).toBe(true);
      expect(node.includedInGovernance).toBe(true);
      expect(node.includedInAIReview).toBe(true);
    }
  });

  it("does not mark a whole paragraph as protected for a quotation in it", async () => {
    const text = 'He said "leave it alone".';
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text,
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text,
                    style: "Normal",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: text.length })),
                  },
                ],
              },
            },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");
    expect(paragraph?.text).toBe(text);
    expect(paragraph?.protectionReason).toBeUndefined();
  });

  it("tags caption-styled paragraphs with the caption protection reason", async () => {
    const text = "Figure 1. Results";
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text,
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text,
                    style: "Caption",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: text.length })),
                  },
                ],
              },
            },
            sync: vi.fn(),
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    const paragraph = snapshot.nodes.find((node) => node.type === "paragraph");
    expect(paragraph?.protectionReason).toBe("caption");
  });

  it("recognises a caption style object and does not fabricate caption protection without a style", async () => {
    const captionText = "Figure 2. Results";
    setWord({
      run: async (func: (context: unknown) => Promise<unknown>) =>
        func({
          document: {
            body: {
              text: `${captionText}\n\nPlain text.`,
              load: vi.fn(),
              paragraphs: {
                load: vi.fn(),
                items: [
                  {
                    text: captionText,
                    style: { name: "Caption" },
                    load: vi.fn(),
                    getRange: vi.fn(() => ({ load: vi.fn(), start: 0, end: captionText.length })),
                  },
                  {
                    text: "Plain text.",
                    load: vi.fn(),
                    getRange: vi.fn(() => ({
                      load: vi.fn(),
                      start: captionText.length + 2,
                      end: captionText.length + 13,
                    })),
                  },
                ],
              },
            },
          },
          sync: vi.fn(),
        }),
      roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    });

    const snapshot = await getStructuredSnapshot();
    const caption = snapshot.nodes.find((node) => node.text === captionText);
    const plain = snapshot.nodes.find((node) => node.text === "Plain text.");
    expect(caption?.protectionReason).toBe("caption");
    expect(plain?.protectionReason).toBeUndefined();
  });
});

describe("resolveSourceRange", () => {
  it("returns nodeId and structuralPath when provided", () => {
    const result = resolveSourceRange("node-123", "body/paragraph/0", 5, 10);
    expect(result.nodeId).toBe("node-123");
    expect(result.structuralPath).toBe("body/paragraph/0");
    expect(result.start).toBe(5);
    expect(result.end).toBe(10);
  });

  it("returns undefined nodeId and structuralPath when not provided", () => {
    const result = resolveSourceRange(undefined, undefined, 5, 10);
    expect(result.nodeId).toBeUndefined();
    expect(result.structuralPath).toBeUndefined();
    expect(result.start).toBe(5);
    expect(result.end).toBe(10);
  });

  it("returns undefined start and end when not provided", () => {
    const result = resolveSourceRange("node-123", "body/paragraph/0");
    expect(result.nodeId).toBe("node-123");
    expect(result.structuralPath).toBe("body/paragraph/0");
    expect(result.start).toBeUndefined();
    expect(result.end).toBeUndefined();
  });
});
