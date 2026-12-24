/** X3 evidence provenance and treatment. */
import { pair, statement, type ExpertCategory } from "./kit";

const cites = (text: string, polarity: "positive" | "negative") =>
  statement(text, {
    predicate: "the site diary recorded flooding",
    polarity,
    documentRefIds: ["Site Diary 4"],
    evidenceBasis: "documentary",
  });

export const X3: ExpertCategory = {
  id: "X3",
  status: "partial",
  cases: [
    ...pair(
      "one source characterised two ways",
      [
        cites("Site Diary 4 records flooding.", "positive"),
        cites("Site Diary 4 records no flooding.", "negative"),
      ],
      [
        cites("Site Diary 4 records flooding.", "positive"),
        cites("Flooding appears in Site Diary 4.", "positive"),
      ],
    ),
    ...pair(
      "source limitation not carried through",
      [
        statement("The survey covered the ground floor only.", {
          predicate: "survey coverage limitation",
          documentRefIds: ["Survey 2"],
        }),
        statement("Survey 2 shows every floor was sound.", {
          predicate: "soundness of all floors",
          documentRefIds: ["Survey 3"],
        }),
      ],
      [],
    ),
  ],
};
