/**
 * ClaimPairDiff (R4, original §11).
 *
 * The deterministic diff between two claims that share a subject.
 * System One must not rediscover this from prose — the resolver
 * produces it once, and the decision model receives it as structured
 * fact.
 */

import type { ExpertReportClaim, ClaimValue, DateValue, ProgrammeContext } from "../contracts";
import type { NormalisedClaim } from "../normalisation";
import { attributionKey, compareDates } from "../checks/primitives";
import { compatibleUnits, toBaseUnit } from "../normalisation";

/** One field the two claims agree on. */
export interface ClaimFieldMatch {
  readonly field: string;
  readonly value: string;
}

/** One field the two claims disagree on. */
export interface ClaimFieldDifference {
  readonly field: string;
  readonly left: string;
  readonly right: string;
}

/** One field where at least one claim has no value. */
export interface ClaimFieldUnknown {
  readonly field: string;
  readonly reason: string;
}

/** The complete diff between two claims. */
export interface ClaimPairDiff {
  readonly matches: readonly ClaimFieldMatch[];
  readonly differences: readonly ClaimFieldDifference[];
  readonly unknowns: readonly ClaimFieldUnknown[];
}

/**
 * Build the diff between two claims that share a subject.
 *
 * The claims are already known to be about the same subject (same
 * entity, event, term, reference, section, or quantum). The diff
 * compares every facet the engine knows about and classifies each
 * as a match, a difference, or an unknown.
 */
export function buildClaimPairDiff(
  left: ExpertReportClaim,
  right: ExpertReportClaim,
  leftNormalisedValues?: readonly ClaimValue[],
  rightNormalisedValues?: readonly ClaimValue[],
): ClaimPairDiff {
  const matches: ClaimFieldMatch[] = [];
  const differences: ClaimFieldDifference[] = [];
  const unknowns: ClaimFieldUnknown[] = [];

  // Entity IDs
  const leftEntityIds = new Set(left.subjectIds);
  const rightEntityIds = new Set(right.subjectIds);
  const sharedEntityIds = [...leftEntityIds].filter((id) => rightEntityIds.has(id));
  if (sharedEntityIds.length > 0) {
    matches.push({ field: "entity", value: sharedEntityIds.join(", ") });
  } else if (leftEntityIds.size > 0 && rightEntityIds.size > 0) {
    differences.push({
      field: "entity",
      left: [...leftEntityIds].join(", "),
      right: [...rightEntityIds].join(", "),
    });
  } else {
    unknowns.push({ field: "entity", reason: "one or both claims lack entity IDs" });
  }

  // Event IDs
  const leftEventIds = new Set(left.eventIds);
  const rightEventIds = new Set(right.eventIds);
  const sharedEventIds = [...leftEventIds].filter((id) => rightEventIds.has(id));
  if (sharedEventIds.length > 0) {
    matches.push({ field: "event", value: sharedEventIds.join(", ") });
  } else if (leftEventIds.size > 0 && rightEventIds.size > 0) {
    differences.push({
      field: "event",
      left: [...leftEventIds].join(", "),
      right: [...rightEventIds].join(", "),
    });
  } else {
    unknowns.push({ field: "event", reason: "one or both claims lack event IDs" });
  }

  // Programme IDs
  const leftProgrammeIds = new Set(left.programmeIds);
  const rightProgrammeIds = new Set(right.programmeIds);
  const sharedProgrammeIds = [...leftProgrammeIds].filter((id) => rightProgrammeIds.has(id));
  if (sharedProgrammeIds.length > 0) {
    matches.push({ field: "programme", value: sharedProgrammeIds.join(", ") });
  } else if (leftProgrammeIds.size > 0 && rightProgrammeIds.size > 0) {
    differences.push({
      field: "programme",
      left: [...leftProgrammeIds].join(", "),
      right: [...rightProgrammeIds].join(", "),
    });
  } else {
    unknowns.push({ field: "programme", reason: "one or both claims lack programme IDs" });
  }

  // Programme context (type, identifier, revision, data date)
  const leftProgrammeContext = programmeContextKey(left.programme);
  const rightProgrammeContext = programmeContextKey(right.programme);
  if (leftProgrammeContext !== null && rightProgrammeContext !== null) {
    if (leftProgrammeContext === rightProgrammeContext) {
      matches.push({ field: "programmeContext", value: leftProgrammeContext });
    } else {
      differences.push({
        field: "programmeContext",
        left: leftProgrammeContext,
        right: rightProgrammeContext,
      });
    }
  } else if (leftProgrammeContext !== null || rightProgrammeContext !== null) {
    unknowns.push({
      field: "programmeContext",
      reason: "one claim lacks programme context",
    });
  }

  // Scenario
  const leftScenario = left.scenario?.type ?? "unknown";
  const rightScenario = right.scenario?.type ?? "unknown";
  if (leftScenario !== "unknown" && rightScenario !== "unknown") {
    if (leftScenario === rightScenario) {
      matches.push({ field: "scenario", value: leftScenario });
    } else {
      differences.push({ field: "scenario", left: leftScenario, right: rightScenario });
    }
  } else {
    unknowns.push({ field: "scenario", reason: "one or both claims lack scenario type" });
  }

  // Period (temporal: periodStart/periodEnd)
  const leftPeriod = periodKey(left.temporal);
  const rightPeriod = periodKey(right.temporal);
  if (leftPeriod !== null && rightPeriod !== null) {
    if (leftPeriod === rightPeriod) {
      matches.push({ field: "period", value: leftPeriod });
    } else {
      differences.push({ field: "period", left: leftPeriod, right: rightPeriod });
    }
  } else {
    unknowns.push({ field: "period", reason: "one or both claims lack period dates" });
  }

  const leftSourceValues = leftNormalisedValues ?? left.values;
  const rightSourceValues = rightNormalisedValues ?? right.values;

  // Unit (from values; converted units are compatible, not a difference)
  const leftUnits = new Set(leftSourceValues.map((v) => v.unit ?? "").filter((u) => u.length > 0));
  const rightUnits = new Set(
    rightSourceValues.map((v) => v.unit ?? "").filter((u) => u.length > 0),
  );
  if (leftUnits.size > 0 && rightUnits.size > 0) {
    const allCompatible =
      [...leftUnits].every((lu) => [...rightUnits].some((ru) => compatibleUnits(lu, ru))) &&
      [...rightUnits].every((ru) => [...leftUnits].some((lu) => compatibleUnits(lu, ru)));
    if (allCompatible) {
      matches.push({
        field: "unit",
        value: [...new Set([...leftUnits, ...rightUnits])].join(", "),
      });
    } else {
      differences.push({
        field: "unit",
        left: [...leftUnits].join(", "),
        right: [...rightUnits].join(", "),
      });
    }
  } else {
    unknowns.push({ field: "unit", reason: "one or both claims lack units" });
  }

  // Value (normalised numeric comparison across every comparable pair)
  const leftValues = leftSourceValues.filter(
    (v): v is ClaimValue & { normalized: number } => v.normalized !== undefined,
  );
  const rightValues = rightSourceValues.filter(
    (v): v is ClaimValue & { normalized: number } => v.normalized !== undefined,
  );
  if (leftValues.length > 0 && rightValues.length > 0) {
    const comparisons: {
      left: ClaimValue;
      right: ClaimValue;
      result: "same" | "differs";
    }[] = [];
    leftValues.forEach((lv) => {
      rightValues.forEach((rv) => {
        const result = compareValues(lv, rv);
        if (result === "same" || result === "differs") {
          comparisons.push({ left: lv, right: rv, result });
        }
      });
    });
    const differing = comparisons.find((entry) => entry.result === "differs");
    if (differing !== undefined) {
      differences.push({
        field: "value",
        left: String(differing.left.normalized),
        right: String(differing.right.normalized),
      });
    } else if (comparisons.length > 0) {
      matches.push({
        field: "value",
        value: String(comparisons[0]!.left.normalized),
      });
    } else {
      unknowns.push({
        field: "value",
        reason: "no comparable normalised values (units or currencies incompatible)",
      });
    }
  } else {
    unknowns.push({ field: "value", reason: "one or both claims lack normalised values" });
  }

  // Scope
  const leftScope = left.scope.kind;
  const rightScope = right.scope.kind;
  if (leftScope !== "unknown" && rightScope !== "unknown") {
    if (leftScope === rightScope) {
      matches.push({ field: "scope", value: leftScope });
    } else {
      differences.push({ field: "scope", left: leftScope, right: rightScope });
    }
  } else {
    unknowns.push({ field: "scope", reason: "one or both claims lack scope kind" });
  }

  // Basis (contractual basis references)
  const leftBasis = left.contractualBasis?.map((b) => b.reference).join(", ") ?? "";
  const rightBasis = right.contractualBasis?.map((b) => b.reference).join(", ") ?? "";
  if (leftBasis && rightBasis) {
    if (leftBasis === rightBasis) {
      matches.push({ field: "basis", value: leftBasis });
    } else {
      differences.push({ field: "basis", left: leftBasis, right: rightBasis });
    }
  } else {
    unknowns.push({ field: "basis", reason: "one or both claims lack contractual basis" });
  }

  // Attribution (speaker + attributedTo)
  const leftAttribution = attributionKey(left);
  const rightAttribution = attributionKey(right);
  if (leftAttribution && rightAttribution) {
    if (leftAttribution === rightAttribution) {
      matches.push({ field: "attribution", value: leftAttribution });
    } else {
      differences.push({ field: "attribution", left: leftAttribution, right: rightAttribution });
    }
  } else {
    unknowns.push({ field: "attribution", reason: "one or both claims lack attribution" });
  }

  // Qualifiers
  const leftQualifiers = left.qualifiers.map((q) => q.text).join("; ");
  const rightQualifiers = right.qualifiers.map((q) => q.text).join("; ");
  if (leftQualifiers && rightQualifiers) {
    if (leftQualifiers === rightQualifiers) {
      matches.push({ field: "qualifiers", value: leftQualifiers });
    } else {
      differences.push({ field: "qualifiers", left: leftQualifiers, right: rightQualifiers });
    }
  } else {
    unknowns.push({ field: "qualifiers", reason: "one or both claims lack qualifiers" });
  }

  // Update relationship (adoption status)
  const leftAdoption = left.adoptionStatus;
  const rightAdoption = right.adoptionStatus;
  if (leftAdoption !== "unknown" && rightAdoption !== "unknown") {
    if (leftAdoption === rightAdoption) {
      matches.push({ field: "updateRelationship", value: leftAdoption });
    } else {
      differences.push({ field: "updateRelationship", left: leftAdoption, right: rightAdoption });
    }
  } else {
    unknowns.push({
      field: "updateRelationship",
      reason: "one or both claims have unknown adoption",
    });
  }

  return { matches, differences, unknowns };
}

/** Build a programme-context key, or null when the claim carries none. */
export function programmeContextKey(programme: ProgrammeContext | undefined): string | null {
  if (programme === undefined) return null;
  const statusDate = programme.statusDate?.iso ?? programme.statusDate?.raw ?? "";
  const dataDate = programme.dataDate?.iso ?? programme.dataDate?.raw ?? "";
  return [
    programme.type,
    programme.identifier ?? "",
    programme.revision ?? "",
    statusDate,
    dataDate,
  ].join("|");
}

/** Whether two claims' programme bases differ by id or programme context. */
export function programmeBasesDiffer(left: ExpertReportClaim, right: ExpertReportClaim): boolean {
  const leftContext = programmeContextKey(left.programme);
  const rightContext = programmeContextKey(right.programme);
  if (leftContext !== null && rightContext !== null && leftContext !== rightContext) {
    return true;
  }
  const leftIds = new Set(left.programmeIds);
  const rightIds = new Set(right.programmeIds);
  if (leftIds.size === 0 || rightIds.size === 0) return false;
  return ![...leftIds].some((id) => rightIds.has(id));
}

/**
 * Whether the pair is a forecast-versus-actual comparison.
 *
 * Role presence alone is not proof: a claim may legitimately carry both its
 * data date and a forecast date. An explicit forecast modality distinguishes
 * the pair, and cross-role date presence only distinguishes when neither side
 * carries both roles.
 */
export function isForecastVsActual(left: NormalisedClaim, right: NormalisedClaim): boolean {
  const leftForecastClaim =
    left.claim.modality === "forecast" || left.claim.claimClass === "FORECAST";
  const rightForecastClaim =
    right.claim.modality === "forecast" || right.claim.claimClass === "FORECAST";
  if (leftForecastClaim !== rightForecastClaim) return true;

  const leftHasForecast = left.claim.temporal.forecastDate !== undefined;
  const leftHasData = left.claim.temporal.dataDate !== undefined;
  const rightHasForecast = right.claim.temporal.forecastDate !== undefined;
  const rightHasData = right.claim.temporal.dataDate !== undefined;
  if ((leftHasForecast && leftHasData) || (rightHasForecast && rightHasData)) {
    return false;
  }
  return (leftHasForecast && rightHasData) || (rightHasForecast && leftHasData);
}

/** Build a period key from temporal context, or null if missing. */
function periodKey(temporal: ExpertReportClaim["temporal"]): string | null {
  const start = temporal.periodStart?.iso ?? temporal.periodStart?.raw;
  const end = temporal.periodEnd?.iso ?? temporal.periodEnd?.raw;
  if (start && end) return `${start}..${end}`;
  if (start) return `${start}..`;
  if (end) return `..${end}`;
  return null;
}

/**
 * Compare two values with unit conversion (C6).
 * Returns "same" | "differs" | "incomparable" | "unrelated".
 */
export function compareValues(
  left: ClaimValue,
  right: ClaimValue,
): "same" | "differs" | "incomparable" | "unrelated" {
  if (left.normalized === undefined || right.normalized === undefined) {
    return "unrelated";
  }
  const leftCurrency = left.currency ?? "";
  const rightCurrency = right.currency ?? "";
  // Currency presence must match before comparing: a currency-bearing value and
  // a currencyless one are not equivalent, even when their units are identical.
  if (leftCurrency !== rightCurrency) {
    return "incomparable";
  }
  const leftUnit = left.unit ?? "";
  const rightUnit = right.unit ?? "";
  if (!compatibleUnits(leftUnit, rightUnit)) {
    return "incomparable";
  }
  // Identical units (including both unitless, currency-only, percentages,
  // counts, or the same unknown unit) compare magnitudes directly. Only a
  // convertible unit pair needs base-unit conversion.
  if (leftUnit.toLowerCase() === rightUnit.toLowerCase()) {
    return left.normalized === right.normalized ? "same" : "differs";
  }
  const leftBase = toBaseUnit(left.normalized, leftUnit);
  const rightBase = toBaseUnit(right.normalized, rightUnit);
  if (leftBase === null || rightBase === null) {
    return "incomparable";
  }
  return leftBase === rightBase ? "same" : "differs";
}

/**
 * Compare two dates with role awareness (C3).
 * Returns "same" | "conflict" | "incomparable".
 */
export function compareDatesByRole(
  left: DateValue,
  right: DateValue,
): "same" | "conflict" | "incomparable" {
  // Reuse the primitives compareDates which handles coarse vs precise
  const leftMatch = {
    iso: left.iso ?? "",
    raw: left.raw,
    year: left.year ?? 0,
    month: left.month ?? 0,
    day: left.day ?? 0,
  };
  const rightMatch = {
    iso: right.iso ?? "",
    raw: right.raw,
    year: right.year ?? 0,
    month: right.month ?? 0,
    day: right.day ?? 0,
  };
  return compareDates(leftMatch, rightMatch);
}
