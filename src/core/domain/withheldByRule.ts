import type { GovernanceRule } from "./GovernanceProfile";

/** Why the author's rule offers no fix, or null when it allows one. */
export function withheldByRule(rule: GovernanceRule | null): string | null {
  if (rule === null || rule.autoFix) return null;
  return `Your governance rule “${rule.description}” reports this without fixing it. Change it in Word.`;
}
