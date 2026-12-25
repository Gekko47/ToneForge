/** What every sheet body is given. */
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";

export interface SheetBodyProps {
  item: ReviewItem;
  onSelect: (resolution: ResolutionOption) => void;
}

/** The *Go to* that belongs beside one passage. */
export function goToFor(item: ReviewItem, passage: number): ResolutionOption | undefined {
  return item.resolutions.find((entry) => entry.passage === passage);
}
