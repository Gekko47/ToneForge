/**
 * Numbers-family profile expectation and percent rendering helpers (H1–H3).
 *
 * Pure: no Office, LLM or UI imports. Kept beside `numberDateVariants.ts` so
 * that file stays under its size cap while the expectation and document-spacing
 * conventions stay shared by the adapter and its resolutions.
 */
import type { VariantRenderContext } from "./adapter";
import { decideGroup } from "./decide";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRulePolicyView,
} from "./types";

export type RenderResult = { text: string; exact: true } | { manual: string };

const PERCENT_TEXT =
  /^(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(%|percent|per[ \t\u00a0\u202f]+cent)$/iu;
const PERCENT_SPACING_TEXT = /^(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(%)$/u;
const PERCENT_SPACING_GROUP = "numbers:percent-spacing";
const RANGE_FORM_BY_STYLE: Readonly<Record<"enDash" | "hyphen" | "to", string>> = {
  enDash: "en-dash",
  hyphen: "hyphen",
  to: "to",
};

/**
 * The explicit policy expectation for one numbers group (reviewed-plan D5).
 *
 * Only range notation is profile-owned. A profile-free policy stays silent so
 * document-only review keeps reporting internal mixing: the synthetic profile's
 * schema default is not an explicit house choice.
 */
export function numbersExpectation(
  policy: VariantRulePolicyView,
  groupKey?: string,
): VariantProfileExpectation {
  if (policy.profileFree === true) return { mode: "silent" };
  if (groupKey !== "numbers:range") return { mode: "silent" };
  const style = policy.language?.numbers?.rangeStyle ?? "enDash";
  if (style === "asWritten") return { mode: "silent" };
  return { mode: "single", formId: RANGE_FORM_BY_STYLE[style] };
}

/** The date shapes a profile can name, by what the review calls them. */
const DATE_FORMATS: Readonly<Record<string, { id: string; format: string }>> = {
  iso: { id: "year-first", format: "YYYY-MM-DD" },
  "text-day-first": { id: "day-month-year", format: "D MMMM YYYY" },
  "day-first": { id: "dmy", format: "DD/MM/YYYY" },
  "month-first": { id: "mdy", format: "MM/DD/YYYY" },
};

export function datePatch(formId: string): ProfilePatch | null {
  const format = DATE_FORMATS[formId];
  return format === undefined
    ? null
    : { path: ["language", "dates", "formats"], value: [{ ...format, preferred: true }] };
}

/** The document's strict dominant percentage-symbol spacing, when it has one. */
export function numberRenderContext(
  occurrences: readonly VariantOccurrence[],
): VariantRenderContext | undefined {
  const counts = new Map<string, number>();
  occurrences.forEach((occurrence) => {
    if (occurrence.groupKey !== PERCENT_SPACING_GROUP || occurrence.exempt !== undefined) return;
    counts.set(occurrence.formId, (counts.get(occurrence.formId) ?? 0) + 1);
  });
  if (counts.size === 0) return undefined;
  const decision = decideGroup({
    forms: [...counts.entries()].map(([formId, count]) => ({ formId, count })),
    profileExpectation: { mode: "silent" },
  });
  if (decision.dominant !== "spaced" && decision.dominant !== "unspaced") return undefined;
  return { percentSpacing: decision.dominant };
}

export function renderPercent(
  text: string,
  targetFormId: string,
  context?: VariantRenderContext,
): RenderResult {
  const match = PERCENT_TEXT.exec(text);
  if (match === null) return { manual: "The percentage could not be read." };
  const number = match[1] ?? "";
  const gap = match[2] ?? "";
  const token =
    targetFormId === "percent-symbol"
      ? "%"
      : targetFormId === "percent-word"
        ? "percent"
        : targetFormId === "percent-two-words"
          ? "per cent"
          : null;
  if (token === null) return { manual: "That percentage form cannot be rendered." };
  if (token === "%") {
    // A percent sign follows the document's dominant spacing rather than the
    // word form's own space (H1).
    const spaced = context?.percentSpacing === "spaced";
    return { text: `${number}${spaced ? " " : ""}%`, exact: true };
  }
  return { text: `${number}${gap.length === 0 ? " " : gap}${token}`, exact: true };
}

export function renderPercentSpacing(text: string, targetFormId: string): RenderResult {
  const match = PERCENT_SPACING_TEXT.exec(text);
  if (match === null) return { manual: "The percentage could not be read." };
  const number = match[1] ?? "";
  if (targetFormId === "spaced") return { text: `${number} %`, exact: true };
  if (targetFormId === "unspaced") return { text: `${number}%`, exact: true };
  return { manual: "That percentage spacing cannot be rendered." };
}
