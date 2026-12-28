/**
 * The document-only policy (Batch 13 / D5).
 *
 * When no style profile exists, Style still runs the verified profile-free
 * checks. This module builds the minimal schema-valid deterministic profile,
 * governance envelope and resolved policy those rules run under, and exports
 * the filter that keeps profile-requiring rules out of the run.
 *
 * The profile identity and timestamps are fixed so repeated scans are
 * byte-identical; no provider or Word access happens here.
 */
import type { DeterministicClassification } from "../../core/domain/Finding";
import {
  GovernanceProfileSchema,
  type GovernanceProfile,
} from "../../core/domain/GovernanceProfile";
import { resolveResolvedPolicy, type ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { StyleProfileSchema, type StyleProfile } from "../../core/domain/StyleProfile";
import type { DeterministicRuleFilter } from "./contracts";
import { ruleById } from "./ruleRegistry";

/** The verified Phase 2 rules that can run without a style profile. */
export const DOCUMENT_ONLY_RULE_IDS = [
  "language/delimiterPairing",
  "language/dateAmbiguous",
  "language/variantSpelling",
  "language/variantUnits",
  "language/variantNumbers",
  "language/variantTypography",
  "language/variantSerialComma",
  "language/variantCapitalisation",
  "language/variantAbbreviations",
  "language/variantCitations",
  "language/usageConventions",
  "language/variantNames",
  "formatting/peerConsistency",
  "integrity/emptyHeading",
  "integrity/internalReferences",
  "integrity/automaticNumbering",
  "integrity/notes",
  "integrity/unfinished",
  "integrity/abbreviationFirstUse",
  "integrity/sourceList",
  "figures/workedAgain",
  "integrity/unknownStyle",
] as const;

const DOCUMENT_ONLY_PROFILE_ID = "00000000-0000-4000-8000-000000000013";
const DOCUMENT_ONLY_GOVERNANCE_ID = "00000000-0000-4000-8000-000000000014";
const DOCUMENT_ONLY_TIMESTAMP = "2026-01-01T00:00:00.000Z";

/** Only rules that explicitly declare they need no profile run in document-only mode. */
export const profileFreeRuleFilter: DeterministicRuleFilter = (rule) =>
  rule.requiresProfile === false;

/** The declared classification for a document-only rule, if it is one. */
export function documentOnlyClassification(
  ruleId: string,
): DeterministicClassification | undefined {
  return ruleById(ruleId)?.classification;
}

function buildDocumentOnlyProfile(): StyleProfile {
  return StyleProfileSchema.parse({
    id: DOCUMENT_ONLY_PROFILE_ID,
    name: "Document-only style checks",
    revision: 1,
    kind: "deterministic",
    measured: {},
    semantic: {},
    typography: {},
    houseStyle: {},
    language: {},
    formatting: { bodyStyle: { styleName: "Normal" } },
    structure: {},
    createdAt: DOCUMENT_ONLY_TIMESTAMP,
    updatedAt: DOCUMENT_ONLY_TIMESTAMP,
    sourceSampleIds: [],
  });
}

function buildDocumentOnlyGovernance(profile: StyleProfile): GovernanceProfile {
  return GovernanceProfileSchema.parse({
    id: DOCUMENT_ONLY_GOVERNANCE_ID,
    version: 1,
    style: profile,
    rules: [],
    scope: {},
    protection: {},
    editorial: {},
    provenance: {
      createdAt: DOCUMENT_ONLY_TIMESTAMP,
      createdBy: "document-only",
      lineage: [],
    },
  });
}

/**
 * The resolved policy for a document-only scan.
 *
 * Uses the minimal schema-valid deterministic profile, a governance envelope
 * carrying no extra rules, and fixed identity/timestamps so repeated scans
 * produce the same report attribution. `profileFree` marks the policy as
 * synthetic so expectation adapters stay silent instead of reading the
 * schema defaults on the blank profile as house-style preferences.
 */
export function documentOnlyPolicy(): ResolvedPolicy {
  const profile = buildDocumentOnlyProfile();
  const governance = buildDocumentOnlyGovernance(profile);
  return { ...resolveResolvedPolicy(profile, governance), profileFree: true };
}
