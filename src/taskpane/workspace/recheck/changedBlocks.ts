/** Which blocks differ between two reads of the document. */
import { diffBlocks, type DocumentStructure } from "../../../analysis/structure";

export function changedBlockIds(
  before: DocumentStructure["blocks"],
  after: DocumentStructure["blocks"],
): ReadonlySet<string> {
  const diff = diffBlocks(before, after);
  return new Set([...diff.changed, ...diff.added, ...diff.removed].map((block) => block.nodeId));
}
