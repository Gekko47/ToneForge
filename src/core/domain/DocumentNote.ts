/**
 * A footnote or endnote, read only when the user asked for notes to be checked (EN-6).
 *
 * Notes are held apart from `DocumentSnapshot.nodes` on purpose. Style, Tone and
 * Substance read nodes, so a note in that list would be restyled, or sent to a provider.
 */
export type NoteKind = "footnote" | "endnote";

export interface DocumentNote {
  readonly kind: NoteKind;
  /** Position among the document's notes of this kind, from 0. */
  readonly index: number;
  readonly text: string;
  /** The paragraph that holds the mark, when Word could say. */
  readonly nodeId?: string;
  /** Where the mark sits in that paragraph's text. */
  readonly markAt?: number;
}
