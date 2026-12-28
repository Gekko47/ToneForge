import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetOpenDocument, openDocumentId } from "../../../src/word/openDocument";

const at = (url: string | undefined) => vi.stubGlobal("Office", { context: { document: { url } } });
/** What the reader gives in Word: the text's own hash, for want of an id. */
const reading = (hash: string) => ({ documentId: hash, contentHash: hash });

describe("which document this is", () => {
  beforeEach(__resetOpenDocument);
  afterEach(() => vi.unstubAllGlobals());

  it("is the same after an edit, and another at another address", () => {
    at("C:/reports/kiln.docx");
    const before = openDocumentId(reading("one"));
    expect(openDocumentId(reading("two"))).toBe(before);
    at("C:/reports/flue.docx");
    expect(openDocumentId(reading("two"))).not.toBe(before);
  });

  it("is the same when an unsaved document is edited and then first saved", () => {
    at(undefined);
    const before = openDocumentId(reading("one"));
    expect(openDocumentId(reading("two"))).toBe(before);
    at("C:/reports/kiln.docx");
    expect(openDocumentId(reading("two"))).toBe(before);
    at("C:/reports/copy.docx");
    expect(openDocumentId(reading("two"))).not.toBe(before);
  });

  it("is the host's own id where there is one", () => {
    at("C:/reports/kiln.docx");
    expect(openDocumentId({ documentId: "id-7", contentHash: "one" })).toBe("id-7");
  });
});
