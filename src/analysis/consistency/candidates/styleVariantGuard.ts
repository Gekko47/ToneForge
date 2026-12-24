/**
 * Style owns surface forms; Substance compares meaning (Batch 47 / D4).
 *
 * Two claims are style-only variants when their predicates and quoted values
 * differ by nothing but forms in the closed variant map. Nothing is stemmed,
 * lowercased at large, converted or repunctuated: an unlisted difference stays
 * a difference.
 */
import { variantKey, type VariantFamily } from "../../../shared/utils/variantKey";
import type { ExpertReportClaim } from "../contracts";

/** The families whose forms never change what a claim asserts. */
const FAMILIES: readonly VariantFamily[] = ["spelling", "capitalisation", "units"];

/** Replace each listed one- or two-word surface with its canonical key. */
function canonical(text: string): string {
  const words = text.trim().split(/\s+/);
  const out: string[] = [];
  let index = 0;
  while (index < words.length) {
    const pair = variantKey(words.slice(index, index + 2).join(" "), FAMILIES);
    if (pair !== null && index + 1 < words.length) {
      out.push(pair);
      index += 2;
      continue;
    }
    const word = words[index] ?? "";
    out.push(variantKey(word, FAMILIES) ?? word);
    index += 1;
  }
  return out.join(" ");
}

function values(claim: ExpertReportClaim): string {
  return (claim.values ?? []).map((value) => canonical(value.raw)).join("|");
}

/** Whether `a` and `b` assert the same thing in different surface forms. */
export function isStyleVariantOnly(a: ExpertReportClaim, b: ExpertReportClaim): boolean {
  return (
    a.polarity === b.polarity &&
    canonical(a.predicate.text) === canonical(b.predicate.text) &&
    values(a) === values(b)
  );
}

/** Whether every claim in a group is a style-only variant of the first. */
export function allStyleVariants(claims: readonly (ExpertReportClaim | undefined)[]): boolean {
  const [first, ...rest] = claims;
  return (
    first !== undefined &&
    rest.every((claim) => claim !== undefined && isStyleVariantOnly(first, claim))
  );
}
