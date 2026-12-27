/**
 * On-screen labels used by remedies and setup guidance.
 *
 * Remedy copy must name the control the user can actually find. Keeping the
 * labels here means the pages and the troubleshooting registry cannot drift
 * apart again.
 */
export const CONTROL_LABEL = {
  aiConnection: "AI connection",
  secondModel: "Second AI model",
  connectOpenRouter: "Connect OpenRouter",
  acceptFinding: "Accept",
  acceptAllOfType: "Accept all of this type",
  model: "Model",
  allowSelection: "Allow Selection",
} as const;

export const REMEDY_PATH = {
  generalProvider: `Settings → AI → ${CONTROL_LABEL.aiConnection} → ${CONTROL_LABEL.connectOpenRouter}`,
  decisionProvider: `Settings → AI → ${CONTROL_LABEL.secondModel} → ${CONTROL_LABEL.connectOpenRouter}`,
  decisionModel: `Settings → AI → ${CONTROL_LABEL.secondModel} → ${CONTROL_LABEL.model}`,
  acceptFindings: `Full review → ${CONTROL_LABEL.acceptFinding} on each finding you want applied`,
  acceptFindingsControl: `Full review → ${CONTROL_LABEL.acceptFinding}`,
  semanticConsent: `Settings → AI → What may be sent → ${CONTROL_LABEL.allowSelection}`,
} as const;
