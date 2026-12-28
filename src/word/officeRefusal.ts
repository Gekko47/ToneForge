/**
 * Surface the request Office.js refused, not just the plan we asked for.
 *
 * When a rich scope is rejected the fallback logs `plan.paragraphProperties`,
 * which cannot say whether the rejected name was a paragraph property or a
 * structural collection (`tables`, `sections`, a header body). Office.js names
 * the actual `load(...)` call in `debugInfo`, so the next run names the cause.
 * Keys avoid the redaction patterns; values still pass credential redaction.
 */
export function describeOfficeRefusal(error: unknown): Record<string, string> {
  const debugInfo = (error as { debugInfo?: { errorLocation?: unknown; statement?: unknown } })
    .debugInfo;
  if (!debugInfo || typeof debugInfo !== "object") return {};
  const context: Record<string, string> = {};
  if (typeof debugInfo.errorLocation === "string") context.officeLocation = debugInfo.errorLocation;
  if (typeof debugInfo.statement === "string") context.officeStatement = debugInfo.statement;
  return context;
}
