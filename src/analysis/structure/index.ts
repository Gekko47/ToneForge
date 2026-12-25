/**
 * Public surface of the shared document structure module.
 *
 * Pure and host-neutral (ADR-0161): Style, Tone and Substance consume the same
 * sections, blocks, exclusions, sentence spans and change detection.
 */

export * from "./types";
export * from "./exclusions";
export * from "./sentences";
export {
  buildStructure,
  diffBlocks,
  type BuildStructureInput,
  type StructureDiff,
} from "./buildStructure";
export {
  buildConsistencyDocument,
  consistencyNodeLocator,
  type ConsistencyDocumentProjection,
} from "./buildConsistencyDocument";
