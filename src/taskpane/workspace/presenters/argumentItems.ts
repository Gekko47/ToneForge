/** What Substance found about questions, reasons and assumptions -> `ReviewItem`s. */
import type {
  ArgumentFinding,
  ArgumentPlace,
} from "../../../analysis/consistency/contracts/argument";
import { MAX_PASSAGE_EXCERPT, type ReviewItem, type ReviewPassage } from "../reviewItem";
import type { RecheckOutcome } from "../resolutions";
import { buildPlacedItems, UNPLACED, type PlacedActions } from "./placedItems";

export const ARGUMENT_CLASS = "argument.";
export const isArgument = (item: ReviewItem): boolean => item.itemClass.startsWith(ARGUMENT_CLASS);

/** Worked out from the words alone, with no answer from the AI. */
const COMPUTED: ReadonlySet<ArgumentFinding["check"]> = new Set(["windows", "programme"]);

const foundBy = ({ check, readFrom, unconfirmed }: ArgumentFinding): string => {
  if (unconfirmed === true) return "Not confirmed";
  return readFrom === "words" || COMPUTED.has(check) ? "Found by comparison" : "Found by AI";
};

export const placeLabel = ({ note, section }: ArgumentPlace): string =>
  note === undefined
    ? section.trim() || UNPLACED
    : `${note.kind === "footnote" ? "Footnote" : "Endnote"} ${note.index + 1}`;

function passageOf(place: ArgumentPlace): ReviewPassage {
  const label = placeLabel(place);
  return {
    role: place.compared === true ? "compared" : "this",
    label,
    excerpt: place.text.slice(0, MAX_PASSAGE_EXCERPT),
    locator: {
      label,
      ...(place.note === undefined ? { startOffset: place.start, endOffset: place.end } : {}),
    },
  };
}

export interface ArgumentActions extends PlacedActions<ArgumentFinding, ArgumentPlace> {
  recheck: (finding: ArgumentFinding) => Promise<RecheckOutcome>;
}

export const buildArgumentItems = (
  findings: readonly ArgumentFinding[],
  actions: ArgumentActions,
) =>
  buildPlacedItems(
    findings.map((finding) => ({
      ...finding,
      ...(finding.check === "unanswered" ? { acceptLabel: "It is answered" } : {}),
    })),
    (finding) => ({
      engine: "substance",
      itemClass: `${ARGUMENT_CLASS}${finding.check}`,
      priority: finding.priority,
      confidenceLabel: foundBy(finding),
      recheck: { mode: "local", run: () => actions.recheck(finding) },
      ...(actions.again?.(finding) === true
        ? { notice: "The words have changed since Substance read them." }
        : {}),
    }),
    passageOf,
    actions,
  );
