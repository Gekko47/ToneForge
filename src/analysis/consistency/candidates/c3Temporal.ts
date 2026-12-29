/**
 * C3: temporal — the same event or date-bearing
 * predicate, with the date type distinguished.
 *
 * Retrieval: claims that share the event (or, when no event id is
 * shared, the date-bearing predicate) and carry a date in the same
 * role. The date key is comparison data, not a blocking key: two
 * claims that give different dates for one event in one role must
 * retrieve together so the comparison can see the conflict. An
 * event date and a reporting date are different facts, so the role
 * stays part of the subject and its date type stays visible.
 *
 * A claim whose own words give a period states neither end of it
 * as the date of the event, so it is left out.
 */

import { dateKey } from "../normalisation/dates";
import { givesPeriod } from "../normalisation/periods";
import type { ConsistencyCandidate, DecisionSubject } from "../contracts";
import type { CheckRetrieval, RetrievalContext } from "./kit";
import { capSubjectClaims, evidenceIdsFor, makeCandidate } from "./kit";

export function retrieveC3(ctx: RetrievalContext): CheckRetrieval {
  const candidates: ConsistencyCandidate[] = [];
  let blockOverflowSkipped = 0;
  let ordinal = 0;

  // Group every date-bearing claim by the subject it is about and the
  // role of the date it carries. The date key itself does not block:
  // two different dates for one event and role must meet here.
  const groups = new Map<string, { groupKey: string; role: string; claimIds: string[] }>();
  ctx.indices.claims.claimIds.forEach((claimId) => {
    const normalised = ctx.indices.claims.byId(claimId);
    if (normalised === null) return;
    if (givesPeriod(normalised.claim.evidence.exactText)) return;
    const groupKey = normalised.claim.eventIds[0] ?? `predicate:${normalised.claim.predicate.text}`;
    normalised.dates.forEach(({ role, date }) => {
      if (dateKey(date) === null) return;
      const mapKey = `${groupKey}|${role}`;
      const group = groups.get(mapKey);
      if (group === undefined) {
        groups.set(mapKey, { groupKey, role, claimIds: [claimId] });
      } else if (!group.claimIds.includes(claimId)) {
        group.claimIds.push(claimId);
      }
    });
  });

  groups.forEach(({ groupKey, role, claimIds }) => {
    if (claimIds.length < 2) return;
    const dateKeys = claimIds
      .map((claimId) => {
        const normalised = ctx.indices.claims.byId(claimId);
        const entry = normalised?.dates.find((candidate) => candidate.role === role);
        return entry === undefined ? null : dateKey(entry.date);
      })
      .filter((key): key is string => key !== null);
    const sharedDate =
      dateKeys.length === claimIds.length &&
      dateKeys.length > 0 &&
      dateKeys.every((key) => key === dateKeys[0]);
    const { kept, skipped } = capSubjectClaims(claimIds, ctx.maxPerSubject);
    blockOverflowSkipped += skipped;
    ordinal += 1;
    const isEvent = !groupKey.startsWith("predicate:");
    const subject: DecisionSubject = {
      kind: "event",
      description: isEvent ? groupKey : groupKey.slice("predicate:".length),
      temporal: role,
    };
    candidates.push(
      makeCandidate(
        "C3",
        ordinal,
        subject,
        kept,
        {
          reasonCodes: [
            sharedDate ? "shared-date" : "different-dates",
            isEvent ? "shared-event" : "shared-predicate",
            `date-type:${role}`,
          ],
          sharedEntityIds: [],
          sharedEventIds: isEvent ? [groupKey] : [],
          sharedProgrammeIds: [],
          sharedMetricIds: [],
        },
        evidenceIdsFor(kept, ctx),
      ),
    );
  });

  return { candidates, blockOverflowSkipped };
}
