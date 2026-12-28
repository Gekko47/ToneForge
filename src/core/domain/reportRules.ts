/** The sets of rules an author can check a report's contents against (SB-18). */
import { z } from "zod";

export const REPORT_RULE_SETS = ["pd35", "ciarb", "iba"] as const;
export const ReportRuleSetSchema = z.enum(REPORT_RULE_SETS);
export type ReportRuleSet = z.infer<typeof ReportRuleSetSchema>;

/** The stored choice, without any set of rules this version does not know. */
export const storedReportRules = (stored: unknown): { reportRules?: ReportRuleSet[] } =>
  Array.isArray(stored)
    ? { reportRules: REPORT_RULE_SETS.filter((set) => stored.includes(set)) }
    : {};
