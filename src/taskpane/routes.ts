/**
 * The one source of truth for where things are in the pane (ADR-0131, ADR-0192).
 *
 * Four places, each with its tabs. A route **key** is stable, because ribbon arrival and
 * links between pages use it; a label is data here and nowhere else.
 */
export type TaskPaneDestination =
  /** Full review: every finding, or one engine's. */
  | "workspace"
  | "review"
  | "tone"
  | "consistency"
  /** Selection: the review of a selected passage. */
  | "semantic-review"
  /** Profile: style, tone and protection. */
  | "profile"
  | "semantic-style"
  | "governance-policy"
  /** Settings: AI, general and help. */
  | "llm-settings"
  | "general-settings"
  | "troubleshooting";

export type PlaceKey = "full-review" | "selection" | "profile" | "settings";

export interface Route {
  readonly key: TaskPaneDestination;
  /** The tab's own name inside its place. */
  readonly label: string;
}

export interface Place {
  readonly key: PlaceKey;
  readonly label: string;
  /** The first is where the place opens. */
  readonly routes: readonly [Route, ...Route[]];
}

export const PLACES: readonly [Place, ...Place[]] = [
  {
    key: "full-review",
    label: "Full review",
    routes: [
      { key: "workspace", label: "All" },
      { key: "review", label: "Style" },
      { key: "tone", label: "Tone" },
      { key: "consistency", label: "Substance" },
    ],
  },
  {
    key: "selection",
    label: "Selection",
    routes: [{ key: "semantic-review", label: "Selection" }],
  },
  {
    key: "profile",
    label: "Profile",
    routes: [
      { key: "profile", label: "Style" },
      { key: "semantic-style", label: "Tone" },
      { key: "governance-policy", label: "Protection" },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    routes: [
      { key: "llm-settings", label: "AI" },
      { key: "general-settings", label: "General" },
      { key: "troubleshooting", label: "Help" },
    ],
  },
];

/** Every destination, so a test can enumerate them rather than repeat them. */
export const TASKPANE_DESTINATIONS: readonly Route[] = PLACES.flatMap(({ routes }) => routes);

export function placeOf(destination: TaskPaneDestination): Place {
  return PLACES.find(({ routes }) => routes.some(({ key }) => key === destination)) ?? PLACES[0];
}

/** The page's title: the name of its place, which the menu and the ribbon also use. */
export function placeLabel(destination: TaskPaneDestination): string {
  return placeOf(destination).label;
}

/** What is spoken on arrival: "Profile, Tone". The first tab needs no second name. */
export function routeLabel(destination: TaskPaneDestination): string {
  const { label, routes } = placeOf(destination);
  const route = routes.find(({ key }) => key === destination);
  return route === undefined || route === routes[0] ? label : `${label}, ${route.label}`;
}

/** A review is a starting point; Profile and Settings are visited from somewhere. */
export function isStartingPlace(destination: TaskPaneDestination): boolean {
  const { key } = placeOf(destination);
  return key === "full-review" || key === "selection";
}
