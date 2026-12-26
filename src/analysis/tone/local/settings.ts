/** The author's choices for local Tone, from the active tone profile when there is one. */
import { DEFAULT_FACTUAL_SECTIONS } from "../../../core/domain/ExpertToneSettings";
import type { SemanticStyleProfile } from "../../../core/domain/SemanticStyleProfile";
import type { LocalToneSettings } from "./types";

export const DEFAULT_LOCAL_TONE: LocalToneSettings = {
  avoid: [],
  allow: [],
  factualSections: DEFAULT_FACTUAL_SECTIONS,
  askLegalConclusions: true,
};

export function localToneSettings(profile: SemanticStyleProfile | undefined): LocalToneSettings {
  if (profile === undefined) return DEFAULT_LOCAL_TONE;
  const { toneAvoid, toneAllow, factualSections, legalConclusionsExpected } =
    profile.lexicalPreferences;
  return {
    avoid: toneAvoid,
    allow: toneAllow ?? [],
    factualSections: factualSections ?? DEFAULT_FACTUAL_SECTIONS,
    askLegalConclusions: legalConclusionsExpected !== true,
  };
}
