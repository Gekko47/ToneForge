/** Spec §4.2 dates: the shape a written date has, and the shape the house prefers. */

import type { Finding } from "../core/domain/Finding";
import {
  DATE_SHAPE_LABELS,
  LOCALE_DATE_SHAPES,
  type DateShapeId,
} from "../core/domain/StyleProfile";
import { mayBeDate } from "../shared/utils/marks";
import { MONTH_NAMES, monthNumber } from "../shared/utils/text";
import type { LanguageCheckOptions } from "./language";
import { makeFinding } from "./languageFinding";

const DAY_FIRST = /^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]{3,9}),?\s+(\d{4})$/iu;
const MONTH_FIRST = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/iu;

/**
 * Name the shape a written date has.
 *
 * **`dmy` and `mdy` are separated here, and this is what makes the locale
 * enforceable.** Both describe `05/03/2026`, and the tool cannot tell which day
 * the author meant — but it *can* tell which order the house wrote the fields in
 * when the first field exceeds 12. `25/12/2026` has no valid month-first reading, so
 * it is day-first by construction; `05/03/2026` could be either, and stays
 * `numeric`.
 *
 * So the locale's default is not applied by guessing at the ambiguous case. It
 * silences the *unambiguous* wrong-order case, and leaves the ambiguous one to the
 * existing `requireUnambiguous` refusal. A locale that tried to resolve `05/03/2026`
 * by convention would be the tool deciding what day a date names — precisely what
 * the rule's own comment says it must not do.
 */
function describeDateShape(found: string): string {
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/u.test(found)) return "year-first";
  if (DAY_FIRST.test(found)) return "day-month-year";
  if (MONTH_FIRST.test(found)) return "month-day-year";
  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/u.exec(found);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    // A first field above 12 cannot be a month, so the order is day-first.
    if (first > 12) return "dmy";
    // A second field above 12 cannot be a day, so the order is month-first.
    if (second > 12) return "mdy";
    // Both fields are valid as either. Reporting a shape here would be a guess.
    return "numeric";
  }
  return "unrecognised";
}

/**
 * Name a shape for a message.
 *
 * `DATE_SHAPE_LABELS` is the same table the date editor offers, so the sentence a
 * finding is reported with and the choice a user makes in the editor come from one
 * list. An id outside it — `unrecognised`, or a profile written before this table
 * existed — is echoed rather than dropped, because silently naming it "numerically"
 * would misdescribe what the rule actually found.
 */
function describeShape(id: string): string {
  return DATE_SHAPE_LABELS[id as DateShapeId] ?? id;
}

/** The fields a recognised date names, and the separator it wrote between them. */
interface DateParts {
  day: number;
  month: number;
  year: string;
  separator: string;
}

/**
 * Read the day, month and year out of a date whose field order is known.
 *
 * The `shape` was already decided by `describeDateShape`, so this does not
 * re-derive it: `dmy` and `mdy` differ only in which captured field is the day,
 * and `numeric` — both fields valid as either — has no order to read and returns
 * null.
 */
function parseDateParts(found: string, shape: string): DateParts | null {
  if (shape === "year-first") {
    const match = /^(\d{4})([-/.])(\d{1,2})[-/.](\d{1,2})$/u.exec(found);
    if (match === null) return null;
    return {
      year: match[1] ?? "",
      month: Number(match[3]),
      day: Number(match[4]),
      separator: match[2] ?? "-",
    };
  }
  if (shape === "dmy" || shape === "mdy") {
    const match = /^(\d{1,2})([-/.])(\d{1,2})[-/.](\d{2,4})$/u.exec(found);
    if (match === null) return null;
    const first = Number(match[1]);
    const second = Number(match[3]);
    return {
      day: shape === "dmy" ? first : second,
      month: shape === "dmy" ? second : first,
      year: match[4] ?? "",
      separator: match[2] ?? "/",
    };
  }
  if (shape === "day-month-year" || shape === "month-day-year") {
    const dayFirst = shape === "day-month-year";
    const match = (dayFirst ? DAY_FIRST : MONTH_FIRST).exec(found);
    if (match === null) return null;
    const month = monthNumber(match[dayFirst ? 2 : 1] ?? "");
    const day = Number(match[dayFirst ? 1 : 2]);
    if (month === null || day < 1 || day > 31) return null;
    // A spelled date carries no separator of its own; a numeric target falls
    // back to the commonest one rather than inventing a hyphen the source never
    // used.
    return { day, month, year: match[3] ?? "", separator: "/" };
  }
  return null;
}

/**
 * Rewrite a field-ordered date into the shape the house prefers (C6, G6).
 *
 * Returns null where the field order is not known — the `numeric` shape, which
 * is the one case where reordering the fields would be the tool deciding which
 * day the date names. That null is what keeps a `language.date.format` finding
 * report-only exactly when it should be, without the caller re-deciding.
 *
 * The source's separator and year width are preserved: a house that wrote
 * `25/12/26` is answered with a rearrangement, not with a four-digit year or a
 * new separator it never used. `day-month-year` is the one shape that spells the
 * month, because naming it is what that shape means.
 */
function formatDateShape(found: string, shape: string, targetId: string): string | null {
  const parts = parseDateParts(found, shape);
  if (parts === null) return null;
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  switch (targetId) {
    case "year-first":
      return `${parts.year}${parts.separator}${mm}${parts.separator}${dd}`;
    case "dmy":
      return `${dd}${parts.separator}${mm}${parts.separator}${parts.year}`;
    case "mdy":
      return `${mm}${parts.separator}${dd}${parts.separator}${parts.year}`;
    case "day-month-year": {
      const name = MONTH_NAMES[parts.month - 1];
      return name === undefined ? null : `${parts.day} ${name} ${parts.year}`;
    }
    default:
      return null;
  }
}

/**
 * Spec §4.2 dates.
 *
 * Reports the *shape* it recognised against the shape the profile prefers. It
 * never resolves which day a period refers to and never compares two dates —
 * that is Semantic Review's job, and a deterministic answer would be a guess.
 */
export function findDateIssues(options: LanguageCheckOptions): Finding[] {
  const { text, rules } = options;
  if (text.length === 0) return [];
  const findings: Finding[] = [];
  const dates = rules.dates;
  const declared = dates.formats.find((format) => format.preferred);

  /*
   * The locale's default shape, and only as a fallback (D5).
   *
   * An explicit `preferred` format always wins — a house that writes `31/05/2026`
   * under an `en-GB` default has made its own choice, and overruling it with the
   * locale beside it would be the tool deciding the house's conventions for it.
   *
   * With no declared preference the locale supplies one. That is the change that
   * makes `locale` enforced rather than decorative: before this, selecting a
   * locale changed nothing at all, because `requireUnambiguous` alone cannot tell
   * a month-first date from a day-first one — only the *preferred shape* can.
   *
   * The reported `profilePath` is the one that actually produced the
   * comparison, so a finding says which setting the user should change to
   * silence it.
   */
  const fallback = LOCALE_DATE_SHAPES[rules.locale];
  const preferred = declared ?? { id: fallback.id, format: fallback.format, preferred: true };
  const preferredPath = declared ? "language.dates.formats" : "language.locale";

  const dateLike =
    /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[A-Za-z]{3,9},?\s+\d{4}\b|\b[A-Z][a-z]{2,8}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b/gu;

  [...text.matchAll(dateLike)].forEach((match) => {
    const { index: start, 0: found } = match;
    if (start === undefined || !mayBeDate(text, start, start + found.length)) return;
    const shape = describeDateShape(found);
    // "14th March" and "04 March" have the day and month in the house's order, and
    // still are not how it writes them.
    const oddDay = shape === "day-month-year" && /^0|^\d+(?:st|nd|rd|th|\s+of)\b/iu.test(found);
    if (shape === preferred.id && !oddDay) return;
    if (shape === "month-day-year") {
      // Not a date at all ("Version 12 2026"), or the named form of a month-first house.
      if (parseDateParts(found, shape) === null || preferred.id === "mdy") return;
    }

    if (shape === "numeric" && dates.requireUnambiguous) {
      findings.push(
        makeFinding({
          category: "language.date.ambiguous",
          ruleId: "language/dateAmbiguous",
          profilePath: "language.dates.requireUnambiguous",
          range: { start, end: start + found.length, unit: "character" },
          message: `${found} could be read day first or month first`,
          severity: "error",
          actual: found,
          expected: "",
          // Reordering the fields would change which day the date names if the
          // reader guessed the other way. The user resolves it; the tool
          // points at it.
          correctionAvailable: false,
          correctionReason:
            "Which field is the day cannot be known without the reader resolving it.",
        }),
      );
      return;
    }

    /*
     * A field-ordered date can be rewritten: `dmy`, `mdy`, `year-first` and
     * `day-month-year` each fix which field is the day, so rearranging them
     * restates the same date (C6, G6). The formatter returns the replacement it
     * computed, or null where the order is unknown — the `numeric` shape, which
     * is the one case where a rewrite would be a guess.
     */
    const reformatted = formatDateShape(found, shape, preferred.id);
    findings.push(
      makeFinding({
        category: "language.date.format",
        ruleId: "language/dates",
        profilePath: preferredPath,
        range: { start, end: start + found.length, unit: "character" },
        message: `Dates in this style are written ${describeShape(preferred.id)}`,
        severity: "warning",
        actual: found,
        expected: reformatted ?? "",
        ...(reformatted === null
          ? {
              correctionAvailable: false,
              correctionReason:
                "Converting between date shapes means deciding which field is the day.",
            }
          : { correctionAvailable: true }),
      }),
    );
  });

  return findings.sort((left, right) => left.range.start - right.range.start);
}
