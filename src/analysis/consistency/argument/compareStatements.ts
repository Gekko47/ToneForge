/** Compares the report's statements, and says who may confirm the conflicts found. */
import type { ConsistencyCheckId, ConsistencyIssue } from "../contracts";
import type { ConsistencyLimitation } from "../contracts/report";
import type { NormalisedClaim } from "../normalisation";
import type { DecisionCache } from "../recheck/decisionCache";
import type { ConfirmationContext, VerificationContext } from "../verification";
import { relationRoles, type RoleModel } from "../verification/relationRoles";
import type { ArgumentReport } from "../contracts/argument";
import { confirmFindings } from "./confirmFindings";
import { reviewArgument, type ArgumentReviewInput } from "./reviewArgument";
import { valueIssues } from "./statedValues";

export interface CompareOptions {
  readonly general: RoleModel;
  readonly second: RoleModel | undefined;
  readonly includeRawText: boolean;
  readonly signal?: AbortSignal | undefined;
  readonly cache?: DecisionCache | undefined;
  /** Findings made already, so that one conflict is not shown twice. */
  readonly already: readonly ConsistencyIssue[];
  readonly checks: readonly ConsistencyCheckId[];
  readonly normalised: readonly NormalisedClaim[];
}

export interface ComparedStatements {
  readonly report: ArgumentReport;
  readonly issues: readonly ConsistencyIssue[];
  readonly limitations: readonly ConsistencyLimitation[];
  readonly judgedApart: NonNullable<VerificationContext["judgedApart"]>;
}

export async function compareStatements(
  input: ArgumentReviewInput,
  options: CompareOptions,
): Promise<ComparedStatements> {
  const { cache, includeRawText, signal } = options;
  const roles = relationRoles(options.general, options.second);
  const found = await reviewArgument(input, {
    ...roles.compares,
    includeRawText,
    signal,
    cache: cache?.relations,
  });
  const confirm: ConfirmationContext = {
    ...roles.confirming(found.answeredBy),
    cache,
    ...(signal === undefined ? {} : { signal }),
  };
  // A pair another check has already reported says more there.
  const known = options.already.map(({ evidence }) => evidence);
  const fresh = found.report.findings.filter(
    ({ check, places: [first, second] }) =>
      check !== "denial" ||
      !known.some(
        ({ left, right }) =>
          (first?.text.includes(left) === true && second?.text.includes(right) === true) ||
          (first?.text.includes(right) === true && second?.text.includes(left) === true),
      ),
  );
  // Only a decision model compares enough pairs to need this.
  const checked =
    roles.compares.provider.answersQuestions === true
      ? await confirmFindings(fresh, confirm)
      : { findings: fresh, skipped: 0 };
  const skipped = found.skipped + checked.skipped;
  const issues = valueIssues(found.values, options.normalised, options.already, options.checks);
  return {
    report: { ...found.report, findings: [...checked.findings] },
    issues,
    limitations: [
      ...(found.unanswered > 0
        ? [{ code: "argument_unanswered" as const, count: found.unanswered }]
        : []),
      ...(skipped > 0 ? [{ code: "argument_cap" as const, count: skipped }] : []),
    ],
    judgedApart: {
      issues: new Set(issues),
      confirm,
    },
  };
}
