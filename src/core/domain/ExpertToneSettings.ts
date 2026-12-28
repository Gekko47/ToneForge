/** What the author can set for the Tone checks that need no AI (ADR-0188). */
import { z } from "zod";

/** Sections that can be asked to hold no opinion. The first four are, unless changed. */
export const FACTUAL_SECTION_CHOICES = [
  "chronology",
  "background",
  "instructions",
  "evidence_considered",
  "introduction",
  "methodology",
] as const;
export type FactualSection = (typeof FACTUAL_SECTION_CHOICES)[number];

export const DEFAULT_FACTUAL_SECTIONS: readonly FactualSection[] = FACTUAL_SECTION_CHOICES.slice(
  0,
  4,
);

/** Optional, so a profile saved before they existed reads exactly as it did. */
export const EXPERT_TONE_FIELDS = {
  /** Built-in words this author accepts. */
  toneAllow: z.array(z.string().trim().min(1)).max(100).optional(),
  factualSections: z.array(z.enum(FACTUAL_SECTION_CHOICES)).optional(),
  /** True when the author's instructions ask for legal conclusions. */
  legalConclusionsExpected: z.boolean().optional(),
} as const;

export type ExpertToneSettings = z.infer<z.ZodObject<typeof EXPERT_TONE_FIELDS>>;

export function isDefaultExpertTone(settings: ExpertToneSettings): boolean {
  const { toneAllow = [], factualSections, legalConclusionsExpected = false } = settings;
  return toneAllow.length === 0 && factualSections === undefined && !legalConclusionsExpected;
}
