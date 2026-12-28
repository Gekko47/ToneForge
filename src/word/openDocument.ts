/**
 * Which document this pane belongs to, whatever has been edited in it.
 *
 * Word gives an add-in no id for a document, and `getStructuredSnapshot` then falls back to
 * a hash of the text, so every edit looked like another document: the author was asked to
 * send again, and answers kept for unchanged text were thrown away. The file's address is
 * steady instead. A document that was never saved has none, and is the same document when
 * its first save gives it one.
 */
import type { DocumentSnapshot } from "../core/domain/DocumentSnapshot";

const UNSAVED = "unsaved document";
let current: { readonly id: string; readonly address: string } | null = null;

export function openDocumentId(
  snapshot: Pick<DocumentSnapshot, "documentId" | "contentHash">,
): string {
  if (snapshot.documentId !== snapshot.contentHash) return snapshot.documentId;
  const host = (globalThis as { Office?: { context?: { document?: { url?: unknown } } } }).Office;
  const url = host?.context?.document?.url;
  const address = typeof url === "string" ? url : "";
  if (current === null) current = { id: address || UNSAVED, address };
  else if (current.address !== address) {
    current = { id: current.address === "" ? current.id : address || UNSAVED, address };
  }
  return current.id;
}

/** Tests only: a new pane. */
export function __resetOpenDocument(): void {
  current = null;
}
