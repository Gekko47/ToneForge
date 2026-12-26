/** Tone findings made on this computer -> `ReviewItem`s. */
import type { LocalToneFinding, TonePlace } from "../../../analysis/tone/local/localTone";
import type { Place } from "../place";
import { LOCAL_TONE_CLASS, type ReviewItem, type ReviewPassage } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import { spanPassage } from "./passages";

const GO_TO = "local-tone-go-to";
const SKIP = "local-tone-skip";
const ACCEPT = "local-tone-accept";

/** Longer than this is a whole sentence, which marking would only make harder to read. */
const MARKED = 60;

export interface LocalToneActions {
  goTo: (finding: LocalToneFinding, place: TonePlace) => void;
  skip: (finding: LocalToneFinding) => void;
  accept: (finding: LocalToneFinding) => void;
  place?: Place | undefined;
}

function passageOf(place: TonePlace, at: Place | undefined): ReviewPassage {
  const passage = spanPassage({
    role: place.compared === true ? "compared" : "this",
    text: place.text,
    nodeId: place.nodeId,
    start: place.start,
    end: place.end,
    fallbackLabel: "This passage",
    place: at,
  });
  if (place.text.length <= MARKED) return passage;
  const { marks: _marks, ...rest } = passage;
  return { ...rest, excerpt: place.text.slice(0, 240) };
}

function locationOf(passages: readonly ReviewPassage[]): string {
  const sections = [
    ...new Set(
      passages.flatMap(({ role, label }) =>
        role === "compared" || label === "This passage" ? [] : [label],
      ),
    ),
  ];
  const [first] = sections;
  if (first === undefined) return "In the text";
  const more = sections.length - 1;
  return more === 0 ? first : `${first} and ${more} more ${more === 1 ? "section" : "sections"}`;
}

function resolutionsOf(finding: LocalToneFinding): ResolutionOption[] {
  const goTo = finding.places.map((_place, index): ResolutionOption => ({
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

export function buildLocalToneItems(
  findings: readonly LocalToneFinding[],
  actions: LocalToneActions,
) {
  const byKey = new Map(findings.map((finding) => [finding.key, finding]));
  const items = findings.map((finding): ReviewItem => {
    const passages = finding.places.map((place) => passageOf(place, actions.place));
    return {
      key: finding.key,
      engine: "tone",
      itemClass: `${LOCAL_TONE_CLASS}${finding.check}`,
      priority: finding.priority,
      confidence: finding.confidence,
      confidenceLabel: "Found on this computer",
      headline: finding.headline,
      summary: finding.summary,
      whyItMatters: finding.whyItMatters,
      passages,
      location: locationOf(passages),
      resolutions: resolutionsOf(finding),
      recheck: { mode: "live" },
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
      else {
        const place = finding.places[resolution.passage ?? 0];
        if (place !== undefined) actions.goTo(finding, place);
      }
    },
  };
}
