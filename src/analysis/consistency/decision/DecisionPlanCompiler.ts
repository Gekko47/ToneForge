/**
 * DecisionPlan compiler (R5, original §17, §18).
 *
 * Compiles unresolved candidates into a typed DecisionPlan with:
 * - Only unresolved E-questions (deterministic answers removed)
 * - Only relevant projected state per check profile
 * - Exact evidence for the claims in scope
 * - Budget enforcement (maxQuestions, maxExpansions)
 * - Redaction toggle honoured (D13)
 */

import { sectionPromiseOf } from "./sectionPromise";
import type {
  CausationContext,
  ConsistencyCandidate,
  ConsistencyCheckId,
  DateValue,
  DelayContext,
  PartyRef,
  ProgrammeContext,
  QuantumContext,
  ResponsibilityContext,
} from "../contracts";
import type { NormalisedClaim } from "../normalisation";
import { DecisionPlanSchema, type DecisionPlan, type DecisionQuestion } from "../contracts/plan";
import type { ProjectedCandidateState, ProjectedClaimState } from "../contracts/plan";
import type {
  DeterministicResolution,
  EQuestion,
} from "../comparison/deterministicEvaluationResolver";
import { evaluationProfile, type EvaluationProfile } from "../comparison/evaluationProfiles";
import { QUESTION_REGISTRY } from "./questionRegistry";
import { allowedContextRequestsForQuestion } from "./systemOne/SystemOneContextPolicy";
import { attributionKey } from "../checks/primitives";

type ProjectedDate = ProjectedClaimState["dates"][number]["date"];
type ProjectedRange = { start?: ProjectedDate; end?: ProjectedDate };
type ProjectedParty = NonNullable<ProjectedClaimState["scenario"]>["owner"];

function projectDate(date: DateValue): ProjectedDate {
  const projected: ProjectedDate = {
    iso: date.iso ?? "",
    raw: date.raw,
    coarse: date.coarse,
  };
  if (date.year !== undefined) projected.year = date.year;
  if (date.month !== undefined) projected.month = date.month;
  if (date.day !== undefined) projected.day = date.day;
  return projected;
}

function projectRange(range: {
  start?: DateValue | undefined;
  end?: DateValue | undefined;
}): ProjectedRange {
  const projected: ProjectedRange = {};
  if (range.start !== undefined) projected.start = projectDate(range.start);
  if (range.end !== undefined) projected.end = projectDate(range.end);
  return projected;
}

function projectParty(party: PartyRef): ProjectedParty {
  const projected: ProjectedParty = { id: party.id, name: party.name };
  if (party.role !== undefined) projected.role = party.role;
  return projected;
}

function projectProgramme(
  programme: ProgrammeContext,
): NonNullable<ProjectedClaimState["programme"]> {
  const projected: NonNullable<ProjectedClaimState["programme"]> = { type: programme.type };
  if (programme.identifier !== undefined) projected.identifier = programme.identifier;
  if (programme.title !== undefined) projected.title = programme.title;
  if (programme.revision !== undefined) projected.revision = programme.revision;
  if (programme.statusDate !== undefined) {
    projected.statusDate = projectDate(programme.statusDate);
  }
  if (programme.dataDate !== undefined) projected.dataDate = projectDate(programme.dataDate);
  if (programme.source !== undefined) projected.source = programme.source;
  return projected;
}

function projectDelay(delay: DelayContext): NonNullable<ProjectedClaimState["delay"]> {
  const projected: NonNullable<ProjectedClaimState["delay"]> = {};
  if (delay.criticality !== undefined) projected.criticality = delay.criticality;
  if (delay.excusability !== undefined) projected.excusability = delay.excusability;
  if (delay.compensability !== undefined) projected.compensability = delay.compensability;
  if (delay.concurrency !== undefined) projected.concurrency = delay.concurrency;
  if (delay.prolongation !== undefined) projected.prolongation = delay.prolongation;
  if (delay.disruption !== undefined) projected.disruption = delay.disruption;
  if (delay.durationText !== undefined) projected.durationText = delay.durationText;
  if (delay.durationDays !== undefined) projected.durationDays = delay.durationDays;
  if (delay.durationBasis !== undefined) projected.durationBasis = delay.durationBasis;
  if (delay.analysisMethod !== undefined) projected.analysisMethod = delay.analysisMethod;
  if (delay.criticalPath !== undefined) projected.criticalPath = delay.criticalPath;
  if (delay.affectedActivities.length > 0) {
    projected.affectedActivities = [...delay.affectedActivities];
  }
  if (delay.cause !== undefined) projected.cause = delay.cause;
  if (delay.effect !== undefined) projected.effect = delay.effect;
  if (delay.programmeBasis !== undefined) projected.programmeBasis = delay.programmeBasis;
  if (delay.analysisWindow !== undefined) {
    projected.analysisWindow = projectRange(delay.analysisWindow);
  }
  if (delay.floatDays !== undefined) projected.floatDays = delay.floatDays;
  if (delay.completionImpact !== undefined) projected.completionImpact = delay.completionImpact;
  return projected;
}

function projectQuantum(quantum: QuantumContext): NonNullable<ProjectedClaimState["quantum"]> {
  const projected: NonNullable<ProjectedClaimState["quantum"]> = {};
  if (quantum.headType !== undefined) projected.headType = quantum.headType;
  if (quantum.costType !== undefined) projected.costType = quantum.costType;
  if (quantum.amount !== undefined) projected.amount = quantum.amount;
  if (quantum.currency !== undefined) projected.currency = quantum.currency;
  if (quantum.baseDate !== undefined) projected.baseDate = projectDate(quantum.baseDate);
  projected.basis = quantum.basis;
  if (quantum.escalation !== undefined) projected.escalation = quantum.escalation;
  if (quantum.valuationPeriod !== undefined) {
    projected.valuationPeriod = projectRange(quantum.valuationPeriod);
  }
  if (quantum.quantity !== undefined) projected.quantity = quantum.quantity;
  if (quantum.unit !== undefined) projected.unit = quantum.unit;
  if (quantum.rate !== undefined) projected.rate = quantum.rate;
  if (quantum.valuationMethod !== undefined) projected.valuationMethod = quantum.valuationMethod;
  if (quantum.gross !== undefined) projected.gross = quantum.gross;
  if (quantum.net !== undefined) projected.net = quantum.net;
  if (quantum.tax !== undefined) projected.tax = quantum.tax;
  if (quantum.overhead !== undefined) projected.overhead = quantum.overhead;
  if (quantum.profit !== undefined) projected.profit = quantum.profit;
  if (quantum.calculationSources.length > 0) {
    projected.calculationSources = [...quantum.calculationSources];
  }
  return projected;
}

function projectCausation(
  causation: CausationContext,
): NonNullable<ProjectedClaimState["causation"]> {
  const projected: NonNullable<ProjectedClaimState["causation"]> = {};
  if (causation.assertedCause !== undefined) projected.assertedCause = causation.assertedCause;
  if (causation.assertedEffect !== undefined) projected.assertedEffect = causation.assertedEffect;
  if (causation.basis !== undefined) projected.basis = causation.basis;
  return projected;
}

function projectResponsibility(
  responsibility: ResponsibilityContext,
): NonNullable<ProjectedClaimState["responsibility"]> {
  const projected: NonNullable<ProjectedClaimState["responsibility"]> = {};
  if (responsibility.party !== undefined) projected.party = projectParty(responsibility.party);
  if (responsibility.allocation !== undefined) projected.allocation = responsibility.allocation;
  if (responsibility.basis !== undefined) projected.basis = responsibility.basis;
  return projected;
}

/** Project a claim to the C-relevant facts for a check profile. */
function projectClaim(claim: NormalisedClaim, profile: EvaluationProfile): ProjectedClaimState {
  const required = new Set(profile.requiredFacts);
  const relevant = new Set(profile.relevantEQuestions);

  const wantsEntities = required.has("entity") || relevant.has("E-ENTITY-SAME");
  const wantsEvents = required.has("event") || relevant.has("E-EVENT-SAME");
  const wantsProgramme = required.has("programme") || relevant.has("E-PROGRAMME-BASIS-SAME");
  const wantsValues =
    required.has("value") ||
    required.has("metric") ||
    required.has("unit") ||
    required.has("currency") ||
    relevant.has("E-VALUE-INCOMPATIBLE") ||
    relevant.has("E-CURRENCY-COMPATIBLE") ||
    relevant.has("E-INCLUSIONS-SAME");
  const wantsDates =
    required.has("period") ||
    required.has("temporal") ||
    relevant.has("E-TEMPORAL-COMPARABLE") ||
    relevant.has("E-DATA-DATE-COMPARABLE") ||
    relevant.has("E-ANALYSIS-WINDOW-SAME") ||
    relevant.has("E-VALUATION-PERIOD-SAME");
  const wantsScope =
    required.has("scope") || relevant.has("E-SCOPE-SAME") || relevant.has("E-SCOPE-EXCEPTION");
  const wantsScenario = required.has("scenario") || relevant.has("E-SCENARIO-SAME");
  const wantsAttribution = required.has("attribution") || relevant.has("E-ATTRIBUTION-COMPATIBLE");
  const wantsQualifiers = required.has("qualifiers") || relevant.has("E-QUALIFIER-RECONCILES");
  const wantsContractualBasis = required.has("basis") || relevant.has("E-BASIS-SAME");
  const wantsDocumentRefs =
    required.has("reference") ||
    required.has("citation") ||
    relevant.has("E-REFERENCE-SUPPORTS-CLAIM");
  const wantsSection =
    required.has("section") || required.has("promise") || relevant.has("E-SECTION-FULFILS-PROMISE");
  const wantsQuantum =
    required.has("quantum") ||
    relevant.has("E-VALUATION-PERIOD-SAME") ||
    relevant.has("E-INCLUSIONS-SAME") ||
    relevant.has("E-CURRENCY-COMPATIBLE") ||
    relevant.has("E-MEASUREMENT-BASIS-SAME");
  const wantsDelay =
    relevant.has("E-ANALYSIS-WINDOW-SAME") ||
    relevant.has("E-MEASUREMENT-BASIS-SAME") ||
    relevant.has("E-CRITICALITY-INCOMPATIBLE") ||
    relevant.has("E-CONCURRENCY-RECONCILES");

  const evidenceAnchor = claim.claim.evidence;
  const evidence: NonNullable<ProjectedClaimState["evidence"]> = {
    exactText: evidenceAnchor.exactText,
    paragraphId: evidenceAnchor.paragraphId,
    sectionPath: wantsSection ? [...evidenceAnchor.sectionPath] : [],
  };
  if (wantsSection && evidenceAnchor.sectionId !== undefined) {
    evidence.sectionId = evidenceAnchor.sectionId;
  }

  return {
    claimId: claim.claim.id,
    predicate: claim.claim.predicate.text,
    subjectIds: wantsEntities ? [...claim.claim.subjectIds] : [],
    eventIds: wantsEvents ? [...claim.claim.eventIds] : [],
    programmeIds: wantsProgramme ? [...claim.claim.programmeIds] : [],
    objectIds: wantsEntities ? [...claim.claim.objectIds] : [],
    workItemIds: wantsEntities ? [...claim.claim.workItemIds] : [],
    documentRefIds: wantsDocumentRefs ? [...claim.claim.documentRefIds] : [],
    ...(wantsProgramme && claim.claim.programme !== undefined
      ? { programme: projectProgramme(claim.claim.programme) }
      : {}),
    values: wantsValues
      ? claim.values.map((value) => ({
          raw: value.raw,
          ...(value.normalized !== undefined ? { normalized: value.normalized } : {}),
          ...(value.unit !== undefined ? { unit: value.unit } : {}),
          ...(value.currency !== undefined ? { currency: value.currency } : {}),
        }))
      : [],
    dates: wantsDates
      ? claim.dates.map((entry) => ({
          role: entry.role,
          date: projectDate(entry.date),
        }))
      : [],
    scope: wantsScope
      ? {
          kind: claim.claim.scope.kind,
          ...(claim.claim.scope.description !== undefined
            ? { description: claim.claim.scope.description }
            : {}),
        }
      : { kind: "unknown" },
    ...(wantsScenario && claim.claim.scenario !== undefined
      ? {
          scenario: {
            type: claim.claim.scenario.type,
            ...(claim.claim.scenario.description !== undefined
              ? { description: claim.claim.scenario.description }
              : {}),
            ...(claim.claim.scenario.owner !== undefined
              ? { owner: projectParty(claim.claim.scenario.owner) }
              : {}),
          },
        }
      : {}),
    ...(wantsAttribution ? { attribution: attributionKey(claim.claim) } : {}),
    qualifiers: wantsQualifiers ? claim.claim.qualifiers.map((q) => q.text) : [],
    contractualBasis: wantsContractualBasis
      ? (claim.claim.contractualBasis ?? []).map((basis) => ({
          reference: basis.reference,
          ...(basis.clause !== undefined ? { clause: basis.clause } : {}),
          ...(basis.text !== undefined ? { text: basis.text } : {}),
        }))
      : [],
    evidence,
    evidenceBasis: claim.claim.evidenceBasis.map((basis) => ({
      anchorId: basis.anchorId,
      role: basis.role ?? "primary",
    })),
    ...(wantsDelay && claim.claim.delay !== undefined
      ? { delay: projectDelay(claim.claim.delay) }
      : {}),
    ...(wantsQuantum && claim.claim.quantum !== undefined
      ? { quantum: projectQuantum(claim.claim.quantum) }
      : {}),
    ...(required.has("causation") && claim.claim.causation !== undefined
      ? { causation: projectCausation(claim.claim.causation) }
      : {}),
    ...(required.has("responsibility") && claim.claim.responsibility !== undefined
      ? { responsibility: projectResponsibility(claim.claim.responsibility) }
      : {}),
  };
}

/**
 * Compile a DecisionPlan with full candidate context.
 * This is the version the engine will call.
 */
export function compileDecisionPlanWithCandidates(
  resolutions: readonly DeterministicResolution[],
  candidates: readonly ConsistencyCandidate[],
  claims: readonly NormalisedClaim[],
  options: {
    revision: string;
    maxQuestions: number;
    maxExpansions: number;
    allowUnredacted: boolean;
  },
): DecisionPlan {
  const byId = new Map(claims.map((c) => [c.claim.id, c]));
  const candidateMap = new Map(candidates.map((c) => [c.id, c]));

  // Filter to only unresolved candidates
  const unresolvedResolutions = resolutions.filter((r) => r.state === "unresolved");

  // Build projected state for each unresolved candidate
  const projectedStates: ProjectedCandidateState[] = [];
  unresolvedResolutions.forEach((resolution) => {
    const candidate = candidateMap.get(resolution.candidateId);
    if (candidate === undefined) return;

    const claimIds = resolution.pairClaimIds ?? candidate.claimIds;
    const claimObjs = claimIds
      .map((id) => byId.get(id))
      .filter((c): c is NormalisedClaim => c !== undefined);

    if (claimObjs.length < 2) return;

    const left = claimObjs[0]!;
    const right = claimObjs[1]!;
    const profile = evaluationProfile(resolution.checkId);
    const diff = resolution.diff ?? { matches: [], differences: [], unknowns: [] };

    projectedStates.push({
      candidateId: resolution.candidateId,
      checkId: resolution.checkId,
      ...sectionPromiseOf(candidate.subject),
      left: projectClaim(left, profile),
      right: projectClaim(right, profile),
      diff: {
        matches: diff.matches.map((match) => ({
          field: match.field,
          value: match.value,
        })),
        differences: diff.differences.map((difference) => ({
          field: difference.field,
          left: difference.left,
          right: difference.right,
        })),
        unknowns: diff.unknowns.map((unknown) => ({
          field: unknown.field,
          reason: unknown.reason,
        })),
      },
      deterministicAnswers: resolution.answers.map((answer) => ({
        question: answer.question,
        holds: answer.holds,
        reason: answer.reason,
      })),
      unresolvedQuestions: resolution.unresolved.map((unresolved) => ({
        question: unresolved.question,
        reason: unresolved.reason,
      })),
    });
  });

  // Compile questions from unresolved E-questions
  const questions: DecisionQuestion[] = [];
  let questionCount = 0;

  projectedStates.forEach((state) => {
    if (questionCount >= options.maxQuestions) return;

    const checkId = state.checkId as ConsistencyCheckId;
    const profile = evaluationProfile(checkId);
    const registry = QUESTION_REGISTRY;

    state.unresolvedQuestions.forEach((unresolved) => {
      if (questionCount >= options.maxQuestions) return;

      const eQuestion = unresolved.question as EQuestion;
      // Only include questions that are relevant to this check
      if (!profile.relevantEQuestions.includes(eQuestion)) return;

      const decisionQuestion = registry.getQuestion(eQuestion, checkId);
      if (decisionQuestion === undefined) return;

      // Make the question ID unique per candidate by prefixing with candidateId
      const uniqueId = `${state.candidateId}:${decisionQuestion.id}`;

      // Fill in the subjectId and only the context this check's profile allows.
      const questionWithSubject: DecisionQuestion = {
        ...decisionQuestion,
        id: uniqueId,
        subjectId: state.candidateId,
        requestedContext: allowedContextRequestsForQuestion(
          eQuestion,
          profile.allowedContextRequests,
        ),
      };

      questions.push(questionWithSubject);
      questionCount++;
    });
  });

  return DecisionPlanSchema.parse({
    revision: options.revision,
    questions,
    projectedStates,
    budget: {
      maxQuestions: options.maxQuestions,
      maxExpansions: options.maxExpansions,
    },
    allowUnredacted: options.allowUnredacted,
    // The first pass carries no expanded context; the engine fills this in for
    // the single rerun of unanswered questions.
    expandedContext: [],
  });
}
