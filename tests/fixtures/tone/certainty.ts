import { fixture } from "./types";

/** T5 firmness, T6 qualifications, T7 evidence, T8 uncertainty, T9 responsibility. */
export const CERTAINTY_FIXTURES = [
  fixture("T5", "assertionStyle.strength", "qualified", "categorical", "conclusions"),
  fixture("T6", "qualificationStyle.frequency", "frequent", "rare", "limitations_assumptions"),
  fixture("T7", "evidenceFraming.attribution", "systematic", "none", "chronology"),
  fixture("T8", "uncertaintyStyle.modality", "frequent", "rare", "limitations_assumptions"),
  fixture("T9", "agency.actorNaming", "explicit", "implicit"),
];
