/** Public surface of the tone review engine. */
export {
  runToneReview,
  ToneConsentError,
  ToneStaleError,
  type ToneProgress,
  type ToneReuse,
  type ToneReviewOptions,
} from "./toneEngine";
export { buildTonePreflight, planToneRun, type TonePreflight } from "./preflight";
export { segmentStructure } from "./segment/segmenter";
export { createToneModelCache, type ToneModelCache } from "./model/cache";
export * from "./contracts";
