/**
 * The text of a Word file the author picked, read on this computer (SB-22).
 *
 * A .docx is a zip of XML, and the browser can open both, so no library is needed. The
 * file is never sent, stored or logged: the caller holds the paragraphs and drops them.
 * Text deleted by a tracked change is left out, and inserted text is read.
 */

export interface EarlierParagraph {
  readonly text: string;
  readonly heading: boolean;
}

export type ReadFailure = "notWord" | "locked" | "tooLarge" | "empty";
export type ReadResult =
  { readonly paragraphs: readonly EarlierParagraph[] } | { readonly failure: ReadFailure };

const MOST_FILE = 60 * 1024 * 1024;
/** A small zip can hold a very large file, so the unpacked size is limited as well. */
const MOST_XML = 80 * 1024 * 1024;
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const W_STRICT = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const MAIN_PART = /\/relationships\/officeDocument$/;

interface Entry {
  readonly method: number;
  readonly size: number;
  readonly at: number;
}

class TooLarge extends Error {}

/** The zip's own list of its files, which is at its end. */
function listEntries(view: DataView): Map<string, Entry> | null {
  const last = view.byteLength - 22;
  let end = last;
  while (end >= 0 && end > last - 65_536 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) return null;
  const entries = new Map<string, Entry>();
  const names = new TextDecoder();
  let at = view.getUint32(end + 16, true);
  let left = view.getUint16(end + 10, true);
  while (left > 0 && view.getUint32(at, true) === 0x02014b50) {
    const length = view.getUint16(at + 28, true);
    const name = names.decode(new Uint8Array(view.buffer, at + 46, length));
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      at: view.getUint32(at + 42, true),
    });
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    left -= 1;
  }
  return entries;
}

async function unpack(view: DataView, { method, size, at }: Entry): Promise<string> {
  const from = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  const packed = new Uint8Array(view.buffer as ArrayBuffer, from, size);
  if (method === 0) return new TextDecoder().decode(packed);
  if (method !== 8) throw new Error("unknown packing");
  const inflate = new DecompressionStream("deflate-raw");
  const writer = inflate.writable.getWriter();
  // A damaged file is reported by the reader below.
  writer.write(packed).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = inflate.readable.getReader();
  const decoder = new TextDecoder();
  let [text, total] = ["", 0];
  let part = await reader.read();
  while (!part.done) {
    total += part.value.byteLength;
    if (total > MOST_XML) {
      await reader.cancel();
      throw new TooLarge();
    }
    text += decoder.decode(part.value, { stream: true });
    part = await reader.read();
  }
  return text + decoder.decode();
}

function parse(xml: string): Document {
  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  if (parsed.getElementsByTagName("parsererror").length > 0) throw new Error("not XML");
  return parsed;
}

const isWord = ({ namespaceURI }: Element): boolean =>
  namespaceURI === W || namespaceURI === W_STRICT;
const valueOf = (element: Element): string =>
  element.getAttributeNS(element.namespaceURI, "val") ?? "";

/** Not part of what the reader of the document sees. */
const LEFT_OUT = new Set(["del", "moveFrom", "instrText", "delText", "pPr", "rPr", "Fallback"]);

function textOf(element: Element): string {
  return [...element.children]
    .map((child) => {
      // A paragraph inside a text box is read as one of its own.
      if (LEFT_OUT.has(child.localName) || (child.localName === "p" && isWord(child))) return "";
      if (!isWord(child)) return textOf(child);
      if (child.localName === "t") return child.textContent;
      if (child.localName === "noBreakHyphen") return "-";
      return ["tab", "br", "cr"].includes(child.localName) ? " " : textOf(child);
    })
    .join("");
}

/** Styles that open a section, whatever language Word names them in. */
function headingStyles(styles: Document | null): ReadonlySet<string> {
  const found = new Set<string>();
  [...(styles?.getElementsByTagNameNS("*", "style") ?? [])].forEach((style) => {
    const [name] = style.getElementsByTagNameNS("*", "name");
    const id = style.getAttributeNS(style.namespaceURI, "styleId");
    if (id === null) return;
    if (
      style.getElementsByTagNameNS("*", "outlineLvl").length > 0 ||
      (name !== undefined && /^(?:heading \d|title)$/i.test(valueOf(name)))
    ) {
      found.add(id);
    }
  });
  return found;
}

function paragraphsOf(main: Document, headings: ReadonlySet<string>): EarlierParagraph[] {
  return [...main.getElementsByTagNameNS("*", "p")].flatMap((paragraph) => {
    if (!isWord(paragraph) || paragraph.closest("Fallback") !== null) return [];
    const text = textOf(paragraph).replace(/\s+/g, " ").trim();
    if (text === "") return [];
    const [style] = paragraph.getElementsByTagNameNS("*", "pStyle");
    return [{ text, heading: style !== undefined && headings.has(valueOf(style)) }];
  });
}

export async function readDocx(file: ArrayBuffer): Promise<ReadResult> {
  if (file.byteLength > MOST_FILE) return { failure: "tooLarge" };
  const view = new DataView(file);
  // A Word file with a password is kept in the older format, which starts this way.
  if (file.byteLength > 8 && view.getUint32(0) === 0xd0cf11e0) return { failure: "locked" };
  try {
    const entries = file.byteLength < 22 ? null : listEntries(view);
    const open = async (name: string): Promise<Document | null> => {
      const entry = entries?.get(name);
      return entry === undefined ? null : parse(await unpack(view, entry));
    };
    const links = await open("_rels/.rels");
    const target = [...(links?.getElementsByTagNameNS("*", "Relationship") ?? [])].find((link) =>
      MAIN_PART.test(link.getAttribute("Type") ?? ""),
    );
    const name = target?.getAttribute("Target")?.replace(/^\//, "") ?? "word/document.xml";
    const main = await open(name);
    if (main === null) return { failure: "notWord" };
    const styles = await open(name.replace(/[^/]*$/, "styles.xml"));
    const paragraphs = paragraphsOf(main, headingStyles(styles));
    return paragraphs.length === 0 ? { failure: "empty" } : { paragraphs };
  } catch (error) {
    // The error may quote the file, so it goes no further.
    return { failure: error instanceof TooLarge ? "tooLarge" : "notWord" };
  }
}
