/**
 * C5: definition — one definition of a term against
 * a usage of it, or against a second definition.
 *
 * Retrieval: a claim defines when its kind says so or
 * its predicate does ("means", "is defined as"). The
 * words before that phrase are what it defines. Each
 * candidate holds two claims, so two usages are never
 * compared with each other.
 */

import type { ConsistencyCandidate } from "../contracts";
import { predicateTerms } from "../indices/TerminologyIndex";
import type { CheckRetrieval, RetrievalContext } from "./kit";
import { capSubjectClaims, evidenceIdsFor, makeCandidate } from "./kit";

// "defined items" describes, and "refers to 90 hours" counts; neither defines.
const DEFINES =
  /(?<!\bby )\bmeans\b(?! of\b)|\b(?:is|are) defined as\b|\bshall mean\b|\bhas the meaning\b/i;

export function retrieveC5(ctx: RetrievalContext): CheckRetrieval {
  const candidates: ConsistencyCandidate[] = [];
  const offered = new Set<string>();
  let blockOverflowSkipped = 0;

  const textOf = (id: string) => ctx.indices.claims.byId(id)?.claim.predicate.text ?? "";
  const defines = (id: string) =>
    ctx.indices.claims.byId(id)?.claim.predicate.kind === "definition" || DEFINES.test(textOf(id));
  // A definition with no words before its phrase may define any term it holds.
  const isAbout = (id: string, term: string) => {
    const found = DEFINES.exec(textOf(id));
    const head = predicateTerms(textOf(id).slice(0, found?.index ?? 0));
    return head.length === 0 || head.includes(term);
  };

  ctx.indices.terminology.terms.forEach((term) => {
    const claimIds = ctx.indices.terminology.claimsFor(term);
    const definitions = claimIds.filter((id) => defines(id) && isAbout(id, term));
    if (definitions.length === 0) return;
    const usages = claimIds.filter((id) => !defines(id));

    const group = [...definitions, ...usages];
    const { kept, skipped } = capSubjectClaims(group, ctx.maxPerSubject);
    blockOverflowSkipped += skipped;

    kept.forEach((left, index) => {
      if (!definitions.includes(left)) return;
      kept.slice(index + 1).forEach((right) => {
        const key = JSON.stringify([left, right].sort());
        if (offered.has(key)) return;
        offered.add(key);
        candidates.push(
          makeCandidate(
            "C5",
            candidates.length + 1,
            { kind: "term", term },
            [left, right],
            {
              reasonCodes: ["defined-term", "term-usage"],
              sharedEntityIds: [],
              sharedEventIds: [],
              sharedProgrammeIds: [],
              sharedMetricIds: [],
            },
            evidenceIdsFor([left, right], ctx),
          ),
        );
      });
    });
  });

  return { candidates, blockOverflowSkipped };
}
