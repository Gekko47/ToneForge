/**
 * Paragraphs written unlike the rest of the report, from the yes-or-no answers.
 *
 * A paragraph is reported only when the answer is near certain and the report's own
 * typical paragraph is clearly not written that way.
 */
import type { SectionFunction } from "../../structure/types";
import type { DepartureCandidate } from "../compare/departures";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ToneIssue } from "../contracts/issue";
import type { ObservedFieldId } from "../contracts/observedFields";
import { ownSentences, shortened } from "../model/decisionReading";
import { MARK_KINDS, type MarkKind, type ParagraphMarks } from "../model/paragraphMarks";
import type { ToneSegment } from "../segment/segmenter";
import { hashText } from "../../../shared/utils/text";
import { buildIssue, type IssueContext } from "./issues";

/** UNCALIBRATED. Planted passages scored 0.94 or more, published reports 0.80 or less. */
const STANDS_OUT = 0.9;
/** UNCALIBRATED: above this, the report's typical paragraph is written that way too. */
const TYPICAL_AT_MOST = 0.3;
/** UNCALIBRATED: above this, the second question does not bear the first one out. */
const CALM_AT_MOST = 0.3;
/** Fewer paragraphs than this show no typical one. */
const FEWEST_PARAGRAPHS = 5;

interface MarkWording {
  readonly dimension: ToneDimensionId;
  readonly field: ObservedFieldId;
  readonly observed: string;
  readonly usual: string;
  readonly headline: string;
  readonly description: string;
  readonly whyItMatters: string;
  readonly reviewPrompts: readonly string[];
}

const WORDING: Readonly<Record<MarkKind, MarkWording>> = {
  overclaimed: {
    dimension: "T5",
    field: "assertionStyle.strength",
    observed: "categorical",
    usual: "qualified",
    headline: "This paragraph claims complete certainty.",
    description:
      "It allows no doubt, other view or other cause. The rest of the report does not write this way.",
    whyItMatters: "A reader may doubt an opinion that admits no other possibility.",
    reviewPrompts: ["Does the evidence rule out every other view?", "Should a limit be stated?"],
  },
  chatty: {
    dimension: "T1",
    field: "tone.stance",
    observed: "conversational_informal",
    usual: "neutral_objective",
    headline: "This paragraph reads like conversation.",
    description: "It uses everyday speech. The rest of the report does not write this way.",
    whyItMatters: "A sudden change of manner can read as a different author.",
    reviewPrompts: ["Is this wording meant for the final report?", "Can it be said plainly?"],
  },
  heated: {
    dimension: "T1",
    field: "tone.stance",
    observed: "critical_evaluative",
    usual: "neutral_objective",
    headline: "This paragraph sounds heated.",
    description: "It reads as angry or scornful. The rest of the report is calmer.",
    whyItMatters: "Strong feeling can make a reader doubt that the view is even-handed.",
    reviewPrompts: ["Can the point be made from the facts alone?", "Is each strong word needed?"],
  },
  personal: {
    dimension: "T1",
    field: "tone.stance",
    observed: "critical_evaluative",
    usual: "neutral_objective",
    headline: "This paragraph criticises a person, not their evidence.",
    description:
      "It comments on honesty, motive or ability. The rest of the report does not write this way.",
    whyItMatters: "A reader may take criticism of a person as taking sides.",
    reviewPrompts: [
      "Can the point be made about the evidence or method?",
      "Is this comment within your instructions?",
    ],
  },
};

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 1;
}

/** Which ways of writing are not the report's own. */
function unusualKinds(all: readonly ParagraphMarks[]): ReadonlySet<MarkKind> {
  if (all.length < FEWEST_PARAGRAPHS) return new Set();
  return new Set(
    MARK_KINDS.filter((kind) => median(all.map(({ likely }) => likely[kind])) <= TYPICAL_AT_MOST),
  );
}

function candidateFor(
  kind: MarkKind,
  segment: ToneSegment,
  { start, end }: ParagraphMarks,
  sectionFunction: SectionFunction,
): DepartureCandidate | undefined {
  const { dimension, field, observed, usual } = WORDING[kind];
  const evidence = ownSentences(segment)
    .filter((sentence) => sentence.start >= start && sentence.end <= end)
    .slice(0, 1)
    .map(shortened);
  if (evidence.length === 0) return undefined;
  const id = hashText([kind, segment.sectionId, segment.text.slice(start, end)].join("|"));
  return {
    id: `tone-${id}`,
    dimension,
    field,
    subcategory: kind,
    observed,
    baseline: { dimension, field, value: usual, origin: "inferred" },
    comparedWith: "document",
    expected: false,
    documentLevel: false,
    steps: 2,
    sectionId: segment.sectionId,
    sectionFunction,
    sectionIds: [segment.sectionId],
    segmentIds: [segment.segmentId],
    evidence,
    judged: true,
    confidence: "moderate",
  };
}

export function markedIssues(
  marks: ReadonlyMap<string, readonly ParagraphMarks[]>,
  context: IssueContext,
): ToneIssue[] {
  const unusual = unusualKinds([...marks.values()].flat());
  const functions = new Map(
    context.observations.map((entry) => [entry.segmentId, entry.sectionFunction]),
  );
  return [...marks].flatMap(([segmentId, paragraphs]) => {
    const segment = context.segments.get(segmentId);
    if (segment === undefined) return [];
    return paragraphs.flatMap((paragraph) => {
      if (paragraph.calm > CALM_AT_MOST) return [];
      // One finding per paragraph, in the order of `MARK_KINDS`.
      const kind = MARK_KINDS.find(
        (each) => unusual.has(each) && paragraph.likely[each] >= STANDS_OUT,
      );
      if (kind === undefined) return [];
      const fn = functions.get(segmentId) ?? "unknown";
      const candidate = candidateFor(kind, segment, paragraph, fn);
      const issue = candidate && buildIssue(candidate, { verdict: "confirmed" }, context);
      if (issue === undefined) return [];
      const { headline, description, whyItMatters, reviewPrompts } = WORDING[kind];
      return [
        {
          ...issue,
          explanation: `${description} ${whyItMatters}`,
          presentation: {
            headline,
            description,
            whyItMatters,
            reviewPrompts: [...reviewPrompts],
            source: "template" as const,
            templateHeadline: headline,
          },
        },
      ];
    });
  });
}
