/**
 * Model-written wording is used only when it passes these checks; otherwise the
 * template stands. It is never read as an instruction or a command.
 */
import type { ToneIssuePresentation } from "../contracts/issue";

export const BANNED_TERMS: readonly RegExp[] = [
  /\bbaseline\b/i,
  /\bdimension\b/i,
  /\badjudicat/i,
  /\bstance code\b/i,
  /\bscore\b/i,
  /\bT(?:1[0-6]|[1-9])\b/,
];

const MARKUP = /[<>`]|\*\*|\[[^\]]*\]\(|^#/m;
const REPLACEMENT = /\b(?:use|replace|change)\b[^.?!]*?(?:instead\b|\bwith\s+["“']|\bto\s+["“'])/i;
const MAX_SENTENCE_WORDS = 25;

export function isSafeWording(text: string, maxLength: number): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return false;
  if (MARKUP.test(trimmed) || REPLACEMENT.test(trimmed)) return false;
  if (BANNED_TERMS.some((term) => term.test(trimmed))) return false;
  return trimmed
    .split(/[.?!]+/)
    .every((sentence) => sentence.trim().split(/\s+/).length <= MAX_SENTENCE_WORDS);
}

export interface ModelWording {
  readonly headline?: string | undefined;
  readonly reviewPrompts?: readonly string[] | undefined;
}

/** Replace only the parts that pass; anything else keeps the template. */
export function applyModelWording(
  template: ToneIssuePresentation,
  wording: ModelWording,
): ToneIssuePresentation {
  const headline =
    wording.headline !== undefined && isSafeWording(wording.headline, 120)
      ? wording.headline.trim()
      : undefined;
  const prompts = wording.reviewPrompts?.filter((prompt) => isSafeWording(prompt, 160));
  const usable = prompts !== undefined && prompts.length >= 2 ? prompts.slice(0, 3) : undefined;
  if (headline === undefined && usable === undefined) return template;
  return {
    ...template,
    headline: headline ?? template.headline,
    reviewPrompts: usable === undefined ? template.reviewPrompts : [...usable],
    source: "model",
  };
}
