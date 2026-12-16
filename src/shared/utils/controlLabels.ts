/**
 * On-screen labels used by remedies and setup guidance.
 *
 * Remedy copy must name the control the user can actually find. Keeping the
 * labels here means the pages and the troubleshooting registry cannot drift
 * apart again.
 */
export const CONTROL_LABEL = {
  generalLlm: "General LLM",
  consistencyDecisionLlm: "Consistency decision LLM",
  connectOpenRouter: "Connect OpenRouter",
  acceptFinding: "Accept",
  acceptAllOfType: "Accept all of this type",
  model: "Model",
  allowSemanticAnalysis: "Allow semantic analysis",
} as const;

export const REMEDY_PATH = {
  generalProvider: `LLM Settings → ${CONTROL_LABEL.generalLlm} → ${CONTROL_LABEL.connectOpenRouter}`,
  decisionProvider: `LLM Settings → ${CONTROL_LABEL.consistencyDecisionLlm} → ${CONTROL_LABEL.connectOpenRouter}`,
  decisionModel: `LLM Settings → ${CONTROL_LABEL.consistencyDecisionLlm} → ${CONTROL_LABEL.model}`,
  acceptFindings: `Deterministic Review → Findings → ${CONTROL_LABEL.acceptFinding} on each finding you want applied`,
  acceptFindingsControl: `Deterministic Review → Findings → ${CONTROL_LABEL.acceptFinding}`,
  semanticConsent: `LLM Settings → Redaction and consent → ${CONTROL_LABEL.allowSemanticAnalysis}`,
} as const;
