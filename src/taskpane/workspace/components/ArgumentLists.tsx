/** Two lists from Substance: each question with its answers, and each assumption. */
import React from "react";
import { Button, mergeClasses } from "@fluentui/react-components";
import { useSheetStyles } from "./sheetStyles";
import { readable } from "../words";

export type Correction = "answered" | "notAnswered" | "notAsked";

/** Exact words, and a way to them in Word. */
export interface ListedPlace {
  text: string;
  section: string;
  goTo: () => void;
}

export interface QuestionRow {
  key: string;
  place: ListedPlace;
  answers: readonly ListedPlace[];
  state: "answered" | "notFound" | "unknown";
  /** Set when the author has corrected this row. */
  own: Correction | undefined;
}

export interface AssumptionRow {
  key: string;
  place: ListedPlace;
  source: "instructed" | "own";
  reliedOn: readonly ListedPlace[];
  known: boolean;
}

export interface ArgumentListsProps {
  questions: readonly QuestionRow[];
  assumptions: readonly AssumptionRow[];
  onCorrect: (key: string, correction: Correction) => void;
}

const MOST_SHOWN = 3;
const STATES = {
  answered: "Answered",
  notFound: "No answer found",
  unknown: "Could not tell",
} as const;

function Quoted({ place, what }: { place: ListedPlace; what: string }): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <div className={styles.row}>
      <p className={styles.text}>{readable(place.text)}</p>
      <Button size="small" aria-label={`Go to ${what}`} onClick={place.goTo}>
        Go to
      </Button>
    </div>
  );
}

function Places({
  places,
  what,
}: {
  places: readonly ListedPlace[];
  what: string;
}): React.ReactNode {
  const styles = useSheetStyles();
  const more = places.length - MOST_SHOWN;
  return (
    <>
      {places.slice(0, MOST_SHOWN).map((place, index) => (
        <div key={index}>
          <p className={styles.note}>{place.section}</p>
          <Quoted place={place} what={`${what} in ${place.section || "the text"}`} />
        </div>
      ))}
      {more > 0 ? <p className={styles.note}>{`and ${more} more`}</p> : null}
    </>
  );
}

export function QuestionList({
  questions,
  onCorrect,
}: Pick<ArgumentListsProps, "questions" | "onCorrect">): React.ReactNode {
  const styles = useSheetStyles();
  if (questions.length === 0) return <p className={styles.note}>No questions left in this list.</p>;
  return (
    <ol className={mergeClasses(styles.list, styles.apart)}>
      {questions.map(({ key, place, answers, state, own }, index) => {
        const name = `question ${index + 1}`;
        return (
          <li key={key} className={styles.tight}>
            <Quoted place={place} what={name} />
            <p className={styles.heading}>
              {`${STATES[state]}${own === undefined ? "" : ", marked by you"}`}
            </p>
            {own === "notAnswered" ? null : (
              <Places places={answers} what={`the answer to ${name}`} />
            )}
            <div className={styles.row}>
              {state === "answered" ? (
                <Button
                  size="small"
                  appearance="subtle"
                  aria-label={`Not answered: ${name}`}
                  onClick={() => onCorrect(key, "notAnswered")}
                >
                  Not answered
                </Button>
              ) : (
                <Button
                  size="small"
                  appearance="subtle"
                  aria-label={`It is answered: ${name}`}
                  onClick={() => onCorrect(key, "answered")}
                >
                  It is answered
                </Button>
              )}
              <Button
                size="small"
                appearance="subtle"
                aria-label={`Not a question: ${name}`}
                onClick={() => onCorrect(key, "notAsked")}
              >
                Not a question
              </Button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function AssumptionList({
  assumptions,
}: Pick<ArgumentListsProps, "assumptions">): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <ol className={mergeClasses(styles.list, styles.apart)}>
      {assumptions.map(({ key, place, source, reliedOn, known }, index) => {
        const name = `assumption ${index + 1}`;
        return (
          <li key={key} className={styles.tight}>
            <Quoted place={place} what={name} />
            <p className={styles.heading}>
              {`${source === "instructed" ? "You were instructed" : "Your own"}. ${
                reliedOn.length > 0
                  ? "Relied on in:"
                  : known
                    ? "Not found in use."
                    : "Could not tell where it is used."
              }`}
            </p>
            <Places places={reliedOn} what={`where ${name} is relied on`} />
          </li>
        );
      })}
    </ol>
  );
}
