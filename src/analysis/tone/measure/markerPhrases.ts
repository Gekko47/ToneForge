/**
 * Multi-word marker lexicons for measured tone features (Batch 34 / W4.2).
 *
 * One phrase per line; `markers.ts` indexes each phrase by its first word once
 * at module load. Phrases avoid repeating a single-word marker of their own
 * class, so a phrase and the word inside it are never double counted.
 */
import type { MarkerClassId } from "./markers";

const LINE_SEPARATOR = /\r?\n/;

function phrases(source: string): readonly string[] {
  return source
    .split(LINE_SEPARATOR)
    .map((phrase) => phrase.trim().toLowerCase())
    .filter((phrase) => phrase.length > 0);
}

export const MARKER_PHRASES: Readonly<Record<MarkerClassId, readonly string[]>> = {
  hedges: phrases(`
    kind of
    sort of
    to some extent
    more or less
    in general
    as a rule
    if anything
    a degree of
    broadly speaking
    generally speaking
  `),
  boosters: phrases(`
    of course
    without doubt
    no doubt
    in fact
    without question
    above all
    at the very least
  `),
  modalStrong: phrases(""),
  modalMedium: phrases(""),
  modalWeak: phrases(""),
  probabilityPhrases: phrases(`
    in all likelihood
    chances are
    odds are
    the probability of
    the likelihood of
    a chance of
  `),
  confidencePhrases: phrases(`
    high confidence
    medium confidence
    moderate confidence
    low confidence
    degree of confidence
    level of confidence
    confidence level
    i am confident
    we are confident
    i am satisfied
    we are satisfied
    i am certain
    we are certain
    balance of probabilities
    beyond reasonable doubt
    with certainty
    reasonable certainty
    cannot be certain
    not certain
  `),
  limitationMarkers: phrases(`
    limited information
    limited evidence
    limited data
    insufficient information
    insufficient evidence
    insufficient data
    cannot confirm
    unable to confirm
    cannot determine
    unable to determine
    not been verified
    have not verified
    not independently verified
    outside the scope
    beyond the scope
    in the absence of
    has not been provided
    have not been provided
    relied upon
    relying on
  `),
  conditionals: phrases(`
    provided that
    subject to
    in the event that
    so long as
    as long as
    on condition that
    unless and until
  `),
  contractions: phrases(""),
  colloquialisms: phrases(`
    a lot
    lots of
    a bit
    a little
    a bunch of
    a couple of
    pretty much
  `),
  legalistic: phrases(`
    pursuant to
    in accordance with
    under the terms of
    in respect of
    by virtue of
    for the avoidance of doubt
    without prejudice
    save as
  `),
  firstPersonSingular: phrases(""),
  firstPersonPlural: phrases(""),
  secondPerson: phrases(""),
  thirdPersonAuthor: phrases(`
    the expert
    the author
    the authors
    the reviewer
    the evaluator
    the writer
    the signatory
    the undersigned
    the expert's
    the author's
  `),
  reportingVerbs: phrases(""),
  passiveAuxiliaries: phrases(""),
  connectiveAdditive: phrases(`
    in addition
    as well
    what is more
    not only
    not only that
  `),
  connectiveContrastive: phrases(`
    on the other hand
    in contrast
    by contrast
    even so
  `),
  connectiveCausal: phrases(`
    as a result
    due to
    owing to
    for this reason
    in consequence
    because of
    thanks to
  `),
  connectiveInferential: phrases(`
    it follows
    this suggests
    this indicates
    this implies
    which means
    that means
    by implication
  `),
  connectiveConcessive: phrases(`
    in spite of
    despite the fact
    regardless of
    granted that
  `),
  connectiveSequencing: phrases(`
    to begin with
    first of all
    after that
    in the first place
    followed by
    at the same time
    to start with
  `),
  connectiveSummary: phrases(`
    in conclusion
    in summary
    to summarise
    to summarize
    in short
    in brief
    on balance
    taken together
    to conclude
    in essence
    all in all
  `),
  evaluative: phrases(""),
  intensifiers: phrases(""),
  stockPhrases: phrases(`
    it is important to note
    it should be noted
    it is worth noting
    it is worth mentioning
    it goes without saying
    at the end of the day
    as a matter of fact
    needless to say
    the fact that
    it is clear that
    it is evident that
    for all intents and purposes
    last but not least
    in order to
    due to the fact that
    in terms of
    with respect to
    at this point in time
    in the process of
    a number of
    a range of
    a variety of
  `),
};
