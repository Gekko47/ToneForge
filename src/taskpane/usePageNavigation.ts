import { useState } from "react";
import { isStartingPlace, placeOf, type TaskPaneDestination } from "./routes";

export interface PageNavigation {
  page: TaskPaneDestination;
  navigate: (destination: TaskPaneDestination) => void;
  /** The page this one was opened from, when it is in another place. */
  parent: TaskPaneDestination | null;
  goToParent: () => void;
}

interface Visit {
  readonly page: TaskPaneDestination;
  readonly from: readonly TaskPaneDestination[];
}

/**
 * The current page, and the way back from Profile and Settings (ADR-0137, ADR-0192).
 *
 * Both are opened from a review to change one thing, so Back returns there. Changing tab
 * inside a place is not a step, and a review is where a new visit starts.
 */
export function visit(current: Visit, destination: TaskPaneDestination): Visit {
  const { page, from } = current;
  if (placeOf(destination) === placeOf(page)) return { page: destination, from };
  if (isStartingPlace(destination)) return { page: destination, from: [] };
  const seen = from.findIndex((entry) => placeOf(entry) === placeOf(destination));
  // Back in a place already on the way: the later steps are undone, not repeated.
  if (seen >= 0) return { page: destination, from: from.slice(0, seen) };
  return { page: destination, from: [...from, page] };
}

export function usePageNavigation(initial: TaskPaneDestination): PageNavigation {
  const [current, setCurrent] = useState<Visit>({ page: initial, from: [] });
  return {
    page: current.page,
    navigate: (destination) => setCurrent((now) => visit(now, destination)),
    parent: current.from.at(-1) ?? null,
    goToParent: () =>
      setCurrent((now) => {
        const back = now.from.at(-1);
        return back === undefined ? now : { page: back, from: now.from.slice(0, -1) };
      }),
  };
}
