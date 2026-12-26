/** Withhold a fix that apply would always refuse, or that the author ruled out (ADR-0179 to ADR-0181). */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { ruleForSource, type GovernanceRule } from "../../core/domain/GovernanceProfile";
import { withheldByRule } from "../../core/domain/withheldByRule";
import { droppedLiterals, keptTextReason } from "../../shared/utils/preservation";
import type { DeterministicFinding } from "./contracts";
import { quotationCheck } from "./protectedFindings";

const QUOTED_FIX_REASON =
  "This would change words inside quotation marks, so ToneForge will not fix it. Edit it in Word.";

function reasonToWithhold(
  finding: DeterministicFinding,
  rule: GovernanceRule | null,
  keepsQuotations: (finding: DeterministicFinding) => boolean,
): string | null {
  const withheld = withheldByRule(rule);
  if (withheld !== null) return withheld;
  if (!keepsQuotations(finding)) return QUOTED_FIX_REASON;
  if (finding.range.unit !== "character" || typeof finding.expected !== "string") return null;
  const dropped = droppedLiterals(finding.actual ?? finding.evidence, finding.expected);
  return dropped.length === 0 ? null : keptTextReason(dropped);
}

/** Built once for each review, with the policy it runs under. */
export function withholdRefusedFixes(
  { rules, governance }: Pick<ResolvedPolicy, "rules" | "governance">,
  nodes: readonly DocumentNode[],
): (finding: DeterministicFinding) => DeterministicFinding {
  const keepsQuotations = quotationCheck(nodes, governance);
  return (finding) => {
    const { deterministic } = finding;
    if (deterministic?.correctionAvailable !== true) return finding;
    const rule = ruleForSource(rules, finding.category);
    const reason = reasonToWithhold(finding, rule, keepsQuotations);
    // A mandatory rule wants each change read, so it never joins a batch.
    if (reason === null && rule?.severity !== "mandatory") return finding;
    const { safeBatchKey: _unsafe, ...metadata } = deterministic;
    return {
      ...finding,
      deterministic:
        reason === null
          ? metadata
          : { ...metadata, correctionAvailable: false, correctionReason: reason },
    };
  };
}
