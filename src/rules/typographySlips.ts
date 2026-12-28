/** Spacing and grouping an author meant to write and did not. */
import type { Finding } from "../core/domain/Finding";
import type { TypographyRules } from "../core/domain/StyleProfile";
import { findMatches, makeFinding } from "./typographyFinding";

/** "was issued , reviewed" and "issued,reviewed". */
export function checkCommaSpacing(text: string, rules: TypographyRules): Finding[] {
  if (!rules.normaliseWhitespace) return [];
  const report = (start: number, end: number, message: string, expected: string): Finding =>
    makeFinding({
      category: "typography.whitespace",
      range: { start, end, unit: "character" },
      message,
      severity: "warning",
      evidence: text.slice(start, end),
      expected,
      profilePath: "typography.normaliseWhitespace",
    });
  return [
    ...findMatches(text, /(?<=[\p{L}\p{N})\]’”"'])[ \u00a0]+,(?=\s|$)/gu).map(({ start, end }) =>
      report(start, end, "Remove the space before a comma", ","),
    ),
    // Words of two letters or more on both sides, so "x,y" and "a,b" stay as written.
    ...findMatches(text, /(?<=\p{Ll}{2}),(?=\p{Ll}{2})/gu).map(({ start, end }) =>
      report(start, end, "Put a space after a comma", ", "),
    ),
  ];
}

/**
 * "12500 units" in a house that groups thousands. A long number alone may be a reference,
 * so a currency symbol before it or a plain word after it has to show it is an amount.
 */
export function checkUngroupedThousands(text: string, rules: TypographyRules): Finding[] {
  const mark = { comma: ",", space: " ", none: undefined }[rules.thousandsSeparator];
  if (mark === undefined) return [];
  const amounts = [
    /(?<=[£$€¥₹₩][ \u00a0]?)[1-9]\d{3,}(?![\p{L}\p{N}]|[-/.,]\d{3})/gu,
    /(?<=(?:^|[\s(])(?:\p{Ll}+[ \u00a0])?)(?<![£$€¥₹₩][ \u00a0]?)[1-9]\d{4,}(?=(?:\.\d+)?[ \u00a0]\p{Ll}{2,})/gu,
  ];
  return amounts.flatMap((pattern) =>
    findMatches(text, pattern).flatMap(({ start, end }) => {
      const digits = text.slice(start, end);
      if (NAMED.test(text.slice(0, start))) return [];
      return [
        makeFinding({
          category: "typography.thousandsSeparator",
          range: { start, end, unit: "character" },
          message: `Use ${mark === "," ? "a comma (,)" : "a space ( )"} as the thousands separator`,
          severity: "warning",
          evidence: digits,
          expected: digits.replace(/\B(?=(?:\d{3})+$)/gu, mark),
        }),
      ];
    }),
  );
}

/** "reference 12500" and "Invoice 12500" name something. */
const NAMED =
  /(?:\p{Lu}[\p{L}\p{N}]*|\b(?:code|contract|drawing|file|id|identifier|instruction|invoice|item|job|no|number|order|project|record|ref|reference|serial))[.:#]?[ \u00a0]+$/u;
