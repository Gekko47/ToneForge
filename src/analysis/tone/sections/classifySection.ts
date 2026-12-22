import type { SectionFunction, SectionFunctionOrigin } from "../../structure/types";
import { matchHeadingPatterns, normalizeHeading } from "./functionLexicon";

/**
 * UNCALIBRATED: initial ceiling for a short first section treated as the
 * title/cover block when it carries no recognisable heading. Calibration
 * replaces this constant with a measured bound.
 */
const TITLE_COVER_MAX_WORDS = 40;

export interface SectionClassification {
  readonly function: SectionFunction;
  readonly origin: SectionFunctionOrigin;
  readonly matchedPattern?: string;
  readonly needsModelClassification: boolean;
}

export interface ClassifySectionInput {
  readonly title: string;
  readonly index: number;
  readonly sectionCount: number;
  /** Outline level; `0` marks an unheaded preamble-style section. */
  readonly level?: number;
  /** Word count of the section body, used only for the title/cover hint. */
  readonly wordCount?: number;
  /** Classification of the parent section, used when the heading matches nothing. */
  readonly parent?: SectionClassification;
}

function classification(
  fn: SectionFunction,
  origin: SectionFunctionOrigin,
  needsModelClassification: boolean,
  matchedPattern?: string,
): SectionClassification {
  return matchedPattern === undefined
    ? { function: fn, origin, needsModelClassification }
    : { function: fn, origin, matchedPattern, needsModelClassification };
}

/**
 * Classifies one section from its heading first, then from the two positional
 * hints (a short unheaded first section, a reference list at the document
 * end), then from its parent section. A heading that matches two different
 * functions is `mixed`; one that matches nothing is `unknown` and asks for
 * model classification rather than guessing.
 */
export function classifySection(input: ClassifySectionInput): SectionClassification {
  const atDocumentEnd = input.sectionCount > 0 && input.index === input.sectionCount - 1;
  const matches = matchHeadingPatterns(input.title, { atDocumentEnd });
  if (matches.length > 1) {
    return classification("mixed", "heading", false);
  }
  const match = matches[0];
  if (match !== undefined) {
    const origin: SectionFunctionOrigin = match.function === "references" ? "position" : "heading";
    return classification(match.function, origin, false, match.source);
  }
  const unheaded = input.level === 0 || normalizeHeading(input.title).length === 0;
  if (
    input.index === 0 &&
    unheaded &&
    input.wordCount !== undefined &&
    input.wordCount <= TITLE_COVER_MAX_WORDS
  ) {
    return classification("title_cover", "position", false);
  }
  if (input.parent !== undefined && input.parent.function !== "unknown") {
    return classification(input.parent.function, "inherited", false);
  }
  return classification("unknown", "unknown", true);
}
