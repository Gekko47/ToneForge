/**
 * What is known about the host before the probe answers: nothing. Every flag is
 * false, so no capability is claimed that was not observed.
 */
import type { AnalysisCapabilities } from "../analysis/analysisContext";

export const UNPROBED_CAPABILITIES: AnalysisCapabilities = {
  supportsInsertText: false,
  supportsReplaceText: false,
  supportsInsertParagraph: false,
  supportsInsertBreak: false,
  supportsStyles: false,
  supportsParagraphFormat: false,
  supportsCharacterFormat: false,
  supportsResetCharacterFormatting: false,
  supportsListLevel: false,
  supportsRevisions: false,
  supportsSelection: false,
  supportsRangedReplacement: false,
  supportsParagraphResolution: false,
  supportsHighlight: false,
  supportsContextMenuApi: false,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  hostName: "unknown",
  hostVersion: null,
};
