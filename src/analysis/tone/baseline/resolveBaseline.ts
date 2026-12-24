/**
 * Document-first baseline with the profile as an explicit overlay (ADR-0167).
 *
 * A governance pin speaks for its whole dimension. An unpinned profile leaf
 * counts only when it differs from the schema default, so an empty profile
 * adds nothing.
 */
import {
  formalityLabel,
  SemanticStyleProfileSchema,
  type SemanticStyleProfile,
} from "../../../core/domain/SemanticStyleProfile";
import type { DocumentAggregate } from "../compare/aggregate";
import { fieldDimension } from "../compare/fieldRules";
import { INFER_MIN_SECTIONS, INFER_MIN_WORDS } from "../constants";
import type { TonePresetId } from "../contracts/baseline";
import {
  OBSERVED_FIELD_IDS,
  OBSERVED_FIELD_KINDS,
  type ObservedFieldId,
  type ObservedValue,
} from "../contracts/observedFields";
import { inferBaseline } from "./inferBaseline";
import { TONE_PRESETS } from "./presets";
import type { BaselineEntry, BaselineSet, ResolvedBaselines } from "./types";

export interface BaselinePolicy {
  readonly semantic: SemanticStyleProfile;
  readonly editorial: { readonly explicitFields: readonly string[] };
}

export interface ResolveBaselineInput {
  readonly aggregate: DocumentAggregate;
  readonly resolvedPolicy?: BaselinePolicy | undefined;
  readonly presetId?: TonePresetId | undefined;
}

const DEFAULTS = SemanticStyleProfileSchema.parse({});

function leaf(profile: SemanticStyleProfile, field: ObservedFieldId): unknown {
  const [group, key] = field.split(".") as [keyof SemanticStyleProfile, string | undefined];
  const value: unknown = profile[group];
  return key === undefined ? value : (value as Record<string, unknown> | undefined)?.[key];
}

function entry(
  field: ObservedFieldId,
  value: ObservedValue["value"],
  origin: BaselineEntry["origin"],
): BaselineEntry {
  return { dimension: fieldDimension(field), field, value, origin };
}

function profileEntries(policy: BaselinePolicy): BaselineEntry[] {
  const { semantic } = policy;
  const pins = new Set(policy.editorial.explicitFields);
  const origin = (group: string): BaselineEntry["origin"] =>
    pins.has(group) ? "governance_pin" : "profile";
  const stated = (field: ObservedFieldId): boolean => {
    const group = field.split(".")[0] ?? "";
    return pins.has(group) || leaf(semantic, field) !== leaf(DEFAULTS, field);
  };
  const entries: BaselineEntry[] = OBSERVED_FIELD_IDS.filter(
    (field) => OBSERVED_FIELD_KINDS[field] === "profile" && !field.startsWith("formality."),
  ).flatMap((field) => {
    const value = leaf(semantic, field);
    if (!stated(field) || value === undefined) return [];
    return [entry(field, value as ObservedValue["value"], origin(field.split(".")[0] ?? ""))];
  });
  if (stated("formality.score")) {
    entries.push(
      entry("formality.label", formalityLabel(semantic.formality.score), origin("formality")),
    );
  }
  const { primary, secondary } = semantic.tone;
  if (pins.has("tone") || primary !== DEFAULTS.tone.primary || secondary.length > 0) {
    entries.push({
      ...entry("tone.stance", primary, origin("tone")),
      traits: [primary, ...secondary],
    });
  }
  if (semantic.lexicalPreferences.toneAvoid.length > 0) {
    entries.push(entry("lexicalPreferences.toneAvoidHits", 0, origin("lexicalPreferences")));
  }
  return entries;
}

function presetBaseline(presetId: TonePresetId): BaselineSet {
  const preset = TONE_PRESETS[presetId];
  const entries: BaselineEntry[] = Object.entries(preset.values).map(([field, value]) =>
    entry(field as ObservedFieldId, value, "preset"),
  );
  entries.push({
    ...entry("tone.stance", preset.traits[0] ?? "neutral", "preset"),
    traits: preset.traits,
  });
  return { mode: "preset", entries };
}

export function resolveBaseline(input: ResolveBaselineInput): ResolvedBaselines {
  const { aggregate, resolvedPolicy, presetId } = input;
  const overlayEntries = resolvedPolicy === undefined ? [] : profileEntries(resolvedPolicy);
  const overlay: BaselineSet | undefined =
    overlayEntries.length === 0 ? undefined : { mode: "profile", entries: overlayEntries };
  const tooShort = aggregate.sectionCount < INFER_MIN_SECTIONS || aggregate.words < INFER_MIN_WORDS;
  if (tooShort && overlay === undefined && presetId !== undefined) {
    return { document: presetBaseline(presetId), noDominantBaseline: [] };
  }
  const inferred = inferBaseline(aggregate);
  const document: BaselineSet = { mode: "inferred", entries: inferred.entries };
  return overlay === undefined
    ? { document, noDominantBaseline: inferred.noDominantBaseline }
    : { document, overlay, noDominantBaseline: inferred.noDominantBaseline };
}
