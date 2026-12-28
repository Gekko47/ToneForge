/** The footnote a passage was compared with, shown under it with its own way to go there. */
import type { DeterministicFinding } from "../../../analysis/deterministic/contracts";
import type { ResolutionOption } from "../resolutions";
import type { ReviewPassage } from "../reviewItem";

export function comparedNote(
  finding: DeterministicFinding,
  goToId: string,
): { passages: ReviewPassage[]; resolutions: ResolutionOption[] } {
  const compared = finding.deterministic?.compared;
  if (compared === undefined) return { passages: [], resolutions: [] };
  const { label, excerpt, mark } = compared;
  return {
    passages: [
      {
        role: "compared",
        label,
        excerpt,
        locator: { label },
        ...(mark === undefined ? {} : { marks: [mark] }),
      },
    ],
    resolutions: [
      {
        id: goToId,
        kind: "edit",
        label: "Go to note",
        description: "Move to this note in the document.",
        placement: "passage",
        passage: 1,
        enabled: true,
      },
    ],
  };
}
