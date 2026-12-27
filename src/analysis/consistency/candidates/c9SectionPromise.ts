/**
 * C9: section promise — what a section says it
 * will do, and the content indexed under it.
 *
 * Retrieval: every section that states an aim.
 * A bare heading promises nothing, so there is
 * nothing to ask about it. Each goes with the claims whose evidence lands
 * in it. The heading and its content are one
 * subject — a section subject, not a claim
 * pair — so the comparison can decide whether
 * the section's content is what its heading
 * promises.
 */

import type { ConsistencyCandidate } from "../contracts";
import type { CheckRetrieval, RetrievalContext } from "./kit";
import { capSubjectClaims, evidenceIdsFor, makeCandidate } from "./kit";
import { conclusionFindingCandidates } from "./linkedCandidates";

export function retrieveC9(ctx: RetrievalContext): CheckRetrieval {
  const candidates: ConsistencyCandidate[] = [];
  let blockOverflowSkipped = 0;
  let ordinal = 0;

  ctx.indices.sections.sections.forEach((section) => {
    // Opening text before the first heading has no heading; a section
    // subject requires a non-empty heading, so it is not a C9 subject.
    if (section.trim().length === 0) return;
    const promise = ctx.sectionPromises?.[section];
    if (promise === undefined) return;
    const claimIds = ctx.indices.sections.claimsFor(section);
    const { kept, skipped } = capSubjectClaims(claimIds, ctx.maxPerSubject);
    blockOverflowSkipped += skipped;
    ordinal += 1;
    candidates.push(
      makeCandidate(
        "C9",
        ordinal,
        { kind: "section", heading: section, promise },
        kept,
        {
          reasonCodes: ["section-content"],
          sharedEntityIds: [],
          sharedEventIds: [],
          sharedProgrammeIds: [],
          sharedMetricIds: [],
        },
        evidenceIdsFor(kept, ctx),
      ),
    );
  });

  candidates.push(...conclusionFindingCandidates(ctx, ordinal + 1));

  return { candidates, blockOverflowSkipped };
}
