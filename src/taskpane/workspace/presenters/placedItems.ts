/** Findings that name their places and leave the decision to the author -> `ReviewItem`s. */
import type { ReviewItem, ReviewPassage } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";

const GO_TO = "placed-go-to";
const SKIP = "placed-skip";
const ACCEPT = "placed-accept";
const AGAIN = "placed-again";

/** No section is known for a passage with this label. */
export const UNPLACED = "This passage";

export interface PlacedFinding<P> {
  readonly key: string;
  readonly headline: string;
  readonly summary: string;
  readonly whyItMatters: string;
  readonly places: readonly P[];
  /** What "Not an issue" is called for this finding. */
  readonly acceptLabel?: string | undefined;
}

export interface PlacedActions<F, P> {
  goTo: (finding: F, place: P) => void;
  skip: (finding: F) => void;
  accept: (finding: F) => void;
  /** Send again, offered where the words have changed since they were read. */
  again?: ((finding: F) => boolean) | undefined;
  sendAgain?: (() => void) | undefined;
}

export type PlacedLook = Pick<
  ReviewItem,
  "engine" | "itemClass" | "priority" | "confidence" | "confidenceLabel" | "recheck" | "notice"
>;

const MAX_PLACE = 48;

/** The words themselves, for text under no heading: rows must be told apart in the list. */
export function quotedPlace(excerpt: string): string {
  const words = excerpt.replace(/\s+/g, " ").trim();
  if (words.length <= MAX_PLACE) return `“${words}”`;
  return `“${words.slice(0, MAX_PLACE).replace(/\s+\S*$/, "")}…”`;
}

function locationOf(passages: readonly ReviewPassage[]): string {
  const sections = [
    ...new Set(
      passages.flatMap(({ role, label }) =>
        role === "compared" || label === UNPLACED ? [] : [label],
      ),
    ),
  ];
  const [first] = sections;
  if (first === undefined) {
    const [passage] = passages;
    return passage === undefined ? "In the text" : quotedPlace(passage.excerpt);
  }
  const more = sections.length - 1;
  return more === 0 ? first : `${first} and ${more} more ${more === 1 ? "section" : "sections"}`;
}

interface Shown<P> {
  readonly place: P;
  readonly passage: ReviewPassage;
}

const sameWords = (one: ReviewPassage, other: ReviewPassage): boolean =>
  one.excerpt === other.excerpt &&
  one.label === other.label &&
  one.role === other.role &&
  one.locator.nodeId === other.locator.nodeId;

/** One quote for each stretch of text, with every marked word in it marked. */
function shownFor<P>(places: readonly P[], passageOf: (place: P) => ReviewPassage): Shown<P>[] {
  return places.reduce<Shown<P>[]>((shown, place) => {
    const passage = passageOf(place);
    const { marks = [] } = passage;
    const at = shown.findIndex(
      (each) => marks.length > 0 && each.passage.marks && sameWords(each.passage, passage),
    );
    const seen = shown[at];
    if (seen === undefined) return [...shown, { place, passage }];
    const both = [...(seen.passage.marks ?? []), ...marks].sort(([one], [other]) => one - other);
    const merged = { ...seen, passage: { ...seen.passage, marks: both } };
    return shown.map((each, index) => (index === at ? merged : each));
  }, []);
}

function resolutionsOf<P>(
  finding: PlacedFinding<P>,
  shown: readonly Shown<P>[],
  again: boolean,
): ResolutionOption[] {
  const goTo = shown.map((_place, index): ResolutionOption => ({
    id: `${GO_TO}:${index}`,
    kind: "edit",
    label: "Go to",
    description: "Move to this passage in the document.",
    placement: "passage",
    passage: index,
    enabled: true,
  }));
  return [
    {
      id: GO_TO,
      kind: "edit",
      label: "Go to",
      description: "Move to the first passage and edit it in Word.",
      placement: "decision",
      passage: 0,
      enabled: true,
    },
    ...(again
      ? [
          {
            id: AGAIN,
            kind: "decide",
            label: "Re-check with AI",
            description: "Send the document again to check this and the other findings.",
            placement: "decision",
            enabled: true,
          } satisfies ResolutionOption,
        ]
      : []),
    ...goTo,
    {
      id: SKIP,
      kind: "acknowledge",
      label: "Acknowledge and skip",
      description: "Mark this as seen and leave it unchanged.",
      placement: "quiet",
      enabled: true,
    },
    {
      id: ACCEPT,
      kind: "notIssue",
      label: finding.acceptLabel ?? "Not an issue",
      description: "Dismiss this for the whole document, for this session.",
      placement: "quiet",
      enabled: true,
    },
  ];
}

export function buildPlacedItems<P, F extends PlacedFinding<P>>(
  findings: readonly F[],
  look: (finding: F) => PlacedLook,
  passageOf: (place: P) => ReviewPassage,
  actions: PlacedActions<F, P>,
) {
  const byKey = new Map(findings.map((finding) => [finding.key, finding]));
  const shownByKey = new Map(
    findings.map((finding) => [finding.key, shownFor(finding.places, passageOf)]),
  );
  const items = findings.map((finding): ReviewItem => {
    const shown = shownByKey.get(finding.key) ?? [];
    const passages = shown.map(({ passage }) => passage);
    const { key, headline, summary, whyItMatters } = finding;
    return {
      ...look(finding),
      key,
      headline,
      summary,
      whyItMatters,
      passages,
      location: locationOf(passages),
      resolutions: resolutionsOf(finding, shown, actions.again?.(finding) === true),
      related: [],
    };
  });
  return {
    items,
    onResolution: (item: ReviewItem, resolution: ResolutionOption): void => {
      const finding = byKey.get(item.key);
      if (finding === undefined) return;
      if (resolution.id === SKIP) actions.skip(finding);
      else if (resolution.id === ACCEPT) actions.accept(finding);
      else if (resolution.id === AGAIN) actions.sendAgain?.();
      else {
        const chosen = shownByKey.get(item.key)?.[resolution.passage ?? 0];
        if (chosen !== undefined) actions.goTo(finding, chosen.place);
      }
    },
  };
}
