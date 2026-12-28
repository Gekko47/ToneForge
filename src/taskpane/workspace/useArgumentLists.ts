/** The questions and the assumptions Substance listed, with the author's corrections. */
import { useState } from "react";
import type { ArgumentPlace } from "../../analysis/consistency/contracts/argument";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { ArgumentListsProps, Correction, ListedPlace } from "./components/ArgumentLists";
import { goToQuoted } from "./goToPassage";
import type { ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import type { ItemStatus } from "./statuses";

export function useArgumentLists(
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  statuses: Readonly<Record<string, ItemStatus>>,
  onOutcome: ReportOutcome,
): ArgumentListsProps {
  /* By the question's own words, so a correction outlives a re-check. Session only. */
  const [corrected, setCorrected] = useState<Readonly<Record<string, Correction>>>({});
  const listed = (place: ArgumentPlace, key: string): ListedPlace => ({
    text: place.text,
    section: place.section,
    goTo: () => void goToQuoted(place, key, onOutcome, true),
  });
  /* "It is answered" on the finding says the same thing as it does here. */
  const ownOf = (key: string): Correction | undefined =>
    corrected[key] ?? (statuses[key] === "notAnIssue" ? "answered" : undefined);
  const { questions = [], assumptions = [] } = report?.argument ?? {};
  return {
    questions: questions.flatMap(({ key, place, answers, state }) => {
      const own = ownOf(key);
      if (own === "notAsked") return [];
      return [
        {
          key,
          place: listed(place, key),
          answers: answers.map((answer) => listed(answer, key)),
          state: own === "notAnswered" ? "notFound" : (own ?? state),
          own,
        },
      ];
    }),
    assumptions: assumptions.map(({ key, place, source, reliedOn, known }) => ({
      key,
      place: listed(place, key),
      source,
      known,
      reliedOn: reliedOn.map((use) => listed(use, key)),
    })),
    onCorrect: (key, correction) => {
      // A finding holds its own "It is answered", so that undoing it is seen here too.
      const held =
        correction === "answered" &&
        questions.some((question) => question.key === key && question.state === "notFound");
      setCorrected(({ [key]: _before, ...others }) =>
        held ? others : { ...others, [key]: correction },
      );
      store.setStatus(key, correction === "notAnswered" ? "open" : "notAnIssue");
    },
  };
}
