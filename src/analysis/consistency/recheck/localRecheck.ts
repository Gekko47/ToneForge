/**
 * Re-check one reported difference against the document as it is now
 * (Batch 52). Text only: no model is called.
 */
import type { ConsistencyIssue } from "../contracts/report";
import { quotedValues, valuesAgreeOnReparse } from "../verification/valueReparse";

export type LocalRecheck = "resolved" | "still_conflicting" | "evidence_changed";

/** The least surrounding text that can identify a sentence after its value changes. */
const MIN_ANCHOR = 12;
const VALUE_SLOT = "([^\\n]{1,40}?)";

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The statement as it reads now: the recorded quote, or the one sentence that
 * differs from it only in its value. `null` when neither can be identified.
 */
export function currentStatement(fullText: string, quote: string): string | null {
  if (quote.length > 0 && fullText.includes(quote)) return quote;
  const [value, ...more] = quotedValues(quote);
  if (value === undefined || more.length > 0) return null;
  const at = quote.indexOf(value.raw);
  const before = quote.slice(0, at);
  const after = quote.slice(at + value.raw.length);
  if (at < 0 || after.length === 0 || before.length + after.length < MIN_ANCHOR) return null;
  const found = [
    ...fullText.matchAll(new RegExp(`${escape(before)}${VALUE_SLOT}${escape(after)}`, "g")),
  ];
  return found.length === 1 ? (found[0]?.[0] ?? null) : null;
}

export function recheckLocal(issue: ConsistencyIssue, fullText: string): LocalRecheck {
  const { left, right } = issue.evidence;
  const nowLeft = currentStatement(fullText, left);
  const nowRight = currentStatement(fullText, right);
  if (nowLeft === left && nowRight === right) return "still_conflicting";
  if (nowLeft === null || nowRight === null) return "evidence_changed";
  if (valuesAgreeOnReparse(issue.checkId, nowLeft, nowRight)) return "resolved";
  const comparable = [nowLeft, nowRight].every((text) => quotedValues(text).length === 1);
  return comparable ? "still_conflicting" : "evidence_changed";
}
