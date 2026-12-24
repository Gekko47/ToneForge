/** Turn queue items into linkable evidence, and links back into card chips. */
import type { RelatedEvidence, RelatedLink } from "../../analysis/combined/relatedFindings";
import type { ConsistencyIssue } from "../../analysis/consistency/contracts/report";
import type { ReviewItem } from "./reviewItem";
import { ENGINE_LABELS } from "./statuses";

const STYLE_TAGS = ["spelling", "abbreviation", "units", "terminology"] as const;
const QUALIFIED = /qualifier|assertion/i;

function substanceTags(item: ReviewItem, issue: ConsistencyIssue | undefined): string[] {
  const x6 = issue?.coverageCategories?.includes("X6") ?? false;
  const qualified = x6 || QUALIFIED.test(issue?.reason ?? "");
  return [item.itemClass, ...(x6 ? ["X6"] : []), ...(qualified ? ["qualified"] : [])];
}

function tagsOf(item: ReviewItem, issue: ConsistencyIssue | undefined): string[] {
  if (item.engine === "substance") return substanceTags(item, issue);
  if (item.engine === "tone") return [item.itemClass];
  const named = `${item.itemClass} ${item.key}`.toLowerCase();
  return STYLE_TAGS.filter((tag) => named.includes(tag.replace(/s$/, "")));
}

export function evidenceFor(
  items: readonly ReviewItem[],
  issueFor: (key: string) => ConsistencyIssue | undefined,
): RelatedEvidence[] {
  return items.map((item) => ({
    engine: item.engine,
    itemId: item.key,
    tags: tagsOf(item, issueFor(item.key)),
    passages: item.passages.map((passage) => ({
      nodeId: passage.locator.nodeId,
      excerpt: passage.excerpt,
    })),
  }));
}

/** The same items, each naming the findings it is linked to, in both directions. */
export function withRelated(
  items: readonly ReviewItem[],
  links: readonly RelatedLink[],
): ReviewItem[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const refs = new Map<string, ReviewItem["related"]>();
  const add = (at: string, other: ReviewItem | undefined): void => {
    if (other === undefined) return;
    const list = refs.get(at) ?? [];
    list.push({
      engine: other.engine,
      itemId: other.key,
      headline: other.headline,
      label: `Also flagged by ${ENGINE_LABELS[other.engine]}`,
    });
    refs.set(at, list);
  };
  links.forEach(({ from, to }) => {
    add(from.itemId, byKey.get(to.itemId));
    add(to.itemId, byKey.get(from.itemId));
  });
  return items.map((item) => {
    const related = refs.get(item.key);
    return related === undefined ? item : { ...item, related };
  });
}
