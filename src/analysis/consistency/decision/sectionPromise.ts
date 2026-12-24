/** What a section subject promises, as the decision model should read it. */
import type { DecisionSubject } from "../contracts";

export function sectionPromiseOf(subject: DecisionSubject): { promise?: string } {
  if (subject.kind !== "section") return {};
  const { heading, promise } = subject;
  return { promise: promise === undefined ? heading : `${heading}: ${promise}` };
}
