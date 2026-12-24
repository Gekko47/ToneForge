/**
 * Starting points for documents too short to show their own behaviour. Each is
 * "a starting point, not a standard" and applies only when the user picks it,
 * the document cannot be inferred from and no profile overlay exists.
 */
import type { SemanticStyleProfile } from "../../../core/domain/SemanticStyleProfile";
import type { TonePresetId } from "../contracts/baseline";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import type { ToneTrait } from "../../../core/domain/SemanticStyleProfile";

export const PRESET_CAVEAT = "starting point, not a standard";

export interface TonePreset {
  readonly label: string;
  readonly traits: readonly ToneTrait[];
  readonly values: Readonly<Partial<Record<ObservedFieldId, ObservedValue["value"]>>>;
}

export const TONE_PRESETS: Readonly<Record<TonePresetId, TonePreset>> = {
  expert_report: {
    label: "Expert report",
    traits: ["restrained", "analytical", "cautious"],
    values: {
      "formality.label": "formal",
      "register.primary": "expert" satisfies SemanticStyleProfile["register"]["primary"],
      "assertionStyle.strength": "qualified",
      "assertionStyle.directness": "measured",
      "qualificationStyle.frequency": "frequent",
      "qualificationStyle.conditionals": true,
      "evidenceFraming.attribution": "systematic",
      "evidenceFraming.explicitReferences": true,
      "uncertaintyStyle.confidenceLanguage": "explicit",
      "uncertaintyStyle.avoidsUnsupportedCertainty": true,
      "lexicalPreferences.evaluativeLanguage": "restrained",
      "conclusionStyle.form": "qualified",
    },
  },
  technical_report: {
    label: "Technical report",
    traits: ["neutral", "explanatory"],
    values: { "formality.label": "formal", "register.primary": "technical" },
  },
  legal_submission: {
    label: "Legal submission",
    traits: ["persuasive", "analytical"],
    values: {
      "formality.label": "highly formal",
      "register.primary": "legal-technical",
      rhetoricalStyle: "argumentative",
    },
  },
};
