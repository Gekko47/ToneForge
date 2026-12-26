/** Tone findings made on this computer -> `ReviewItem`s. */
import type { LocalToneFinding, TonePlace } from "../../../analysis/tone/local/localTone";
import type { Place } from "../place";
import { LOCAL_TONE_CLASS, type ReviewPassage } from "../reviewItem";
import { spanPassage } from "./passages";
import { buildPlacedItems, UNPLACED, type PlacedActions } from "./placedItems";

/** Longer than this is a whole sentence, which marking would only make harder to read. */
const MARKED = 60;

export interface LocalToneActions extends PlacedActions<LocalToneFinding, TonePlace> {
  place?: Place | undefined;
}

function passageOf(place: TonePlace, at: Place | undefined): ReviewPassage {
  const passage = spanPassage({
    role: place.compared === true ? "compared" : "this",
    text: place.text,
    nodeId: place.nodeId,
    start: place.start,
    end: place.end,
    fallbackLabel: UNPLACED,
    place: at,
  });
  if (place.text.length <= MARKED) return passage;
  const { marks: _marks, ...rest } = passage;
  return { ...rest, excerpt: place.text.slice(0, 240) };
}

export const buildLocalToneItems = (
  findings: readonly LocalToneFinding[],
  actions: LocalToneActions,
) =>
  buildPlacedItems(
    findings,
    ({ check, priority, confidence }) => ({
      engine: "tone",
      itemClass: `${LOCAL_TONE_CLASS}${check}`,
      priority,
      confidence,
      confidenceLabel: "Found on this computer",
      recheck: { mode: "live" },
    }),
    (place: TonePlace) => passageOf(place, actions.place),
    actions,
  );
