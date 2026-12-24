/**
 * How far one observed value is from another (decisions Part B, Table D).
 *
 * `0` is compatible, `1` a departure and `2` a departure large enough to mark
 * the candidate as high. Ordered fields count steps, numbers use bands and
 * everything else departs on any mismatch.
 */
import { formalityLabel } from "../../../core/domain/SemanticStyleProfile";
import { TONE_DIMENSIONS, type ToneDimensionId } from "../contracts/dimensions";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import { STANCE_TRAITS, type ObservedStance } from "../contracts/stance";

export type DepartureSteps = 0 | 1 | 2;

/** UNCALIBRATED: sentence target words that differ by this much depart. */
export const SENTENCE_TARGET_DEPARTURE_WORDS = 8;

/** UNCALIBRATED: paragraph targets this many times apart depart. */
export const PARAGRAPH_TARGET_DEPARTURE_RATIO = 2;

const ladder = (source: string): readonly string[] => source.split("|");

const ORDERED: Readonly<Partial<Record<ObservedFieldId, readonly string[]>>> = {
  "assertionStyle.strength": ladder("provisional|conditional|qualified|categorical"),
  "voice.construction": ladder("active|balanced|passive"),
  "voice.authorialPresence": ladder("absent|restrained|explicit"),
  "formality.label": ladder("informal|neutral|formal|highly formal"),
  "qualificationStyle.frequency": ladder("rare|occasional|frequent"),
  "uncertaintyStyle.modality": ladder("rare|occasional|frequent"),
  "qualificationStyle.strength": ladder("light|moderate|heavy"),
  "evidenceFraming.attribution": ladder("none|occasional|systematic"),
  "technicality.density": ladder("low|medium|high"),
  "sentenceArchitecture.complexity": ladder("simple|moderate|complex"),
  "lexicalPreferences.evaluativeLanguage": ladder("none|restrained|explicit"),
  "sentenceArchitecture.sentenceVariability": ladder("low|medium|high"),
};

const asSteps = (distance: number): DepartureSteps => (distance >= 2 ? 2 : distance >= 1 ? 1 : 0);

export function fieldDimension(field: ObservedFieldId): ToneDimensionId {
  const key = field.split(".")[0];
  const dimension = TONE_DIMENSIONS.find((entry) => entry.profileKey === key);
  if (dimension === undefined) throw new Error(`No tone dimension for field ${field}`);
  return dimension.id;
}

function labelSteps(observed: number, baseline: number): DepartureSteps {
  const labels = ORDERED["formality.label"] ?? [];
  return asSteps(
    Math.abs(labels.indexOf(formalityLabel(observed)) - labels.indexOf(formalityLabel(baseline))),
  );
}

/** Traits decide stance: stances sharing a profile trait are compatible. */
function stanceSteps(observed: string, baseline: string): DepartureSteps {
  if (observed === baseline) return 0;
  const traits: readonly string[] = STANCE_TRAITS[observed as ObservedStance] ?? [];
  const other: readonly string[] = STANCE_TRAITS[baseline as ObservedStance] ?? [baseline];
  return traits.some((trait) => other.includes(trait)) ? 0 : 1;
}

export function fieldSteps(
  field: ObservedFieldId,
  observed: ObservedValue["value"],
  baseline: ObservedValue["value"],
): DepartureSteps {
  if (field === "tone.stance") return stanceSteps(String(observed), String(baseline));
  const order = ORDERED[field];
  if (order !== undefined) {
    const from = order.indexOf(String(observed));
    const to = order.indexOf(String(baseline));
    return from < 0 || to < 0 ? 0 : asSteps(Math.abs(from - to));
  }
  if (typeof observed === "number" && typeof baseline === "number") {
    if (field === "formality.score") return labelSteps(observed, baseline);
    if (field === "sentenceArchitecture.targetWords") {
      return asSteps(Math.floor(Math.abs(observed - baseline) / SENTENCE_TARGET_DEPARTURE_WORDS));
    }
    if (field === "paragraphArchitecture.targetWords") {
      const ratio = Math.max(observed, baseline) / Math.max(1, Math.min(observed, baseline));
      return asSteps(Math.floor(Math.log(ratio) / Math.log(PARAGRAPH_TARGET_DEPARTURE_RATIO)));
    }
    if (field === "lexicalPreferences.toneAvoidHits") return observed > baseline ? 1 : 0;
  }
  return observed === baseline ? 0 : 1;
}
