/** Builds the nodes Word would give for a report with automatic numbering. */
import type { DocumentNode } from "../../src/core/domain/DocumentSnapshot";
import { makeNode } from "../unit/rules/variants/fixtures";

export interface Line {
  readonly text: string;
  readonly label?: string;
  readonly level?: number;
  readonly list?: number;
  readonly style?: string;
  readonly type?: DocumentNode["type"];
  readonly caption?: boolean;
  readonly references?: DocumentNode["crossReferences"];
}

/** A numbered report paragraph, such as 4.12, in the report's own list. */
export const para = (
  label: string,
  text = "The works continued.",
  more: Partial<Line> = {},
): Line => ({
  text,
  label,
  level: 1,
  list: 1,
  style: "Report Para",
  type: "listItem",
  ...more,
});

export const section = (label: string, text: string): Line => ({
  text,
  label,
  level: 0,
  list: 1,
  style: "Heading 1",
  type: "heading",
});

export const plain = (text: string, style = "Quote"): Line => ({ text, style });

export const captionLine = (text: string): Line => ({ text, style: "Caption", caption: true });

export function buildReport(lines: readonly Line[]) {
  let cursor = 0;
  const styles = new Map<string, string>();
  const nodes = lines.map((line, index): DocumentNode => {
    const start = cursor;
    cursor += line.text.length + 1;
    const nodeId = `p${index}`;
    styles.set(nodeId, line.style ?? "Normal");
    const node = makeNode(line.text, start, {
      nodeId,
      type: line.type ?? "paragraph",
      includedInGovernance: line.caption !== true,
    });
    return {
      ...node,
      ...(line.caption === true ? { protectionReason: "caption" } : {}),
      ...(line.label === undefined
        ? {}
        : { numbering: { label: line.label, level: line.level ?? 0, listId: line.list ?? 1 } }),
      ...(line.references === undefined ? {} : { crossReferences: line.references }),
    };
  });
  return { nodes, styles };
}
