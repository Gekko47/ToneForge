/**
 * Reads a passage again before a difference that rests on one reading of it is raised.
 *
 * The AI is asked the same question about the passage, and is not told what it said before.
 * A difference it does not find twice is dropped. This is agreement with itself, not proof.
 */
import { isReliable } from "../compare/aggregate";
import { stepsAgainst, type DepartureCandidate } from "../compare/departures";
import { TONE_MAX_ADJUDICATIONS } from "../constants";
import type { ObservedDimension, SegmentObservation } from "../contracts/observation";
import { profileSegments, type ProfileSegmentsOptions } from "../model/profileSegments";
import type { ToneSegment } from "../segment/segmenter";

export interface SecondReading {
  /** Candidates the second reading did not find. */
  readonly dropped: ReadonlySet<string>;
  /** Candidates whose passage has no second reading. */
  readonly unread: ReadonlySet<string>;
  /** Of those unread, the ones left out because the run reached its limit. */
  readonly capped: number;
}

export const NOT_READ_AGAIN: SecondReading = { dropped: new Set(), unread: new Set(), capped: 0 };

/** One passage, judged by the AI, with no other passage to support it. */
export const restsOnOneReading = (candidate: DepartureCandidate): boolean =>
  !candidate.expected && candidate.judged && candidate.segmentIds.length === 1;

function foundAgain(candidate: DepartureCandidate, again: SegmentObservation): boolean {
  return (again.dimensions as readonly ObservedDimension[])
    .filter(
      ({ dimension, applicable, origin, confidence }) =>
        dimension === candidate.dimension && applicable && isReliable(origin, confidence),
    )
    .some(({ values }) => {
      const own = values.filter(({ field }) => field === candidate.field);
      return own.length > 0 && stepsAgainst(own, candidate.baseline) > 0;
    });
}

export async function readAgain(
  candidates: readonly DepartureCandidate[],
  segments: ReadonlyMap<string, ToneSegment>,
  options: ProfileSegmentsOptions,
): Promise<SecondReading> {
  // A decision model gives the same answer to the same question. Its check asks another way.
  if (options.provider.answersQuestions === true) return NOT_READ_AGAIN;
  const doubtful = candidates.filter(restsOnOneReading);
  const looked = doubtful.slice(0, TONE_MAX_ADJUDICATIONS);
  const passageIds = [...new Set(looked.flatMap(({ segmentIds }) => segmentIds))];
  const passages = passageIds.flatMap((id) => segments.get(id) ?? []);
  const read = new Map<string, SegmentObservation>();
  if (passages.length > 0) {
    try {
      // Never from the cache, which holds the first reading.
      const { observations, unanswered } = await profileSegments(passages, {
        ...options,
        cache: undefined,
        onProgress: undefined,
      });
      observations
        .filter(({ segmentId }) => !unanswered.has(segmentId))
        .forEach((observation) => read.set(observation.segmentId, observation));
    } catch {
      // Every call failed or the run was stopped, so nothing was read again.
    }
  }
  const dropped = new Set<string>();
  const unread = new Set<string>();
  doubtful.forEach((candidate) => {
    const again = read.get(candidate.segmentIds[0] ?? "");
    if (again === undefined) unread.add(candidate.id);
    else if (!foundAgain(candidate, again)) dropped.add(candidate.id);
  });
  return { dropped, unread, capped: doubtful.length - looked.length };
}
