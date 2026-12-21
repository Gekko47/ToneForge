/**
 * Plain-text review log for *Copy log* (v2 W2.3).
 *
 * The log starts with the queue counts, then lists every item with its
 * headline, location, status and any note. It is plain text so the author can
 * paste it into a note or an email; it never includes hidden markup.
 */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import type { ReviewItem } from "../reviewItem";
import { ITEM_STATUS_LABELS, type ItemStatus } from "../statuses";

export interface ReviewLogInput {
  items: readonly ReviewItem[];
  statuses: Readonly<Record<string, ItemStatus>>;
  notes?: Readonly<Record<string, string>> | undefined;
}

function itemLocation(item: ReviewItem): string {
  const first = item.passages[0];
  if (first === undefined) return "No location";
  return first.locator.label ?? first.label;
}

function countLine(input: ReviewLogInput): string {
  let resolved = 0;
  input.items.forEach((item) => {
    const status = input.statuses[item.key] ?? "open";
    if (status === "fixed" || status === "acknowledged" || status === "notAnIssue") {
      resolved += 1;
    }
  });
  return `${input.items.length - resolved} open · ${resolved} resolved`;
}

/** Build the plain-text log: counts first, then each item's details. */
export function buildReviewLog(input: ReviewLogInput): string {
  const lines: string[] = [countLine(input)];
  input.items.forEach((item, index) => {
    const status = input.statuses[item.key] ?? "open";
    const note = input.notes?.[item.key];
    lines.push("");
    lines.push(`${index + 1}. ${item.headline}`);
    lines.push(`Location: ${itemLocation(item)}`);
    lines.push(`Status: ${ITEM_STATUS_LABELS[status]}`);
    if (note !== undefined && note.trim().length > 0) {
      lines.push(`Note: ${note.trim()}`);
    }
  });
  return lines.join("\n");
}

const useStyles = makeStyles({
  log: {
    margin: 0,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontSize: tokens.fontSizeBase200,
  },
});

export default function ReviewLog(input: ReviewLogInput): React.ReactNode {
  const styles = useStyles();
  return (
    <section aria-label="Review log">
      <pre className={styles.log}>{buildReviewLog(input)}</pre>
    </section>
  );
}
