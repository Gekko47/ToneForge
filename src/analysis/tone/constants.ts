/**
 * Tone engine constants (Batch 34 / W4.2).
 *
 * Every value that shapes tone measurement, segmentation, batching, baseline
 * inference or caps lives here; `ToneReport.limits` echoes them so a report is
 * reproducible. Initial values are marked UNCALIBRATED and are replaced only
 * with measured evidence.
 */

/** UNCALIBRATED: sentence word count above which a sentence counts as long (T11). */
export const LONG_SENTENCE_WORDS = 30;

/** Per-100-word rate denominator used by every measured feature. */
export const RATE_PER_100_WORDS = 100;

/** UNCALIBRATED: minimum observed words before a measured dimension applies. */
export const MIN_WORDS_FOR_OBSERVATION = 40;

/** UNCALIBRATED: words at which measured confidence becomes moderate. */
export const MODERATE_CONFIDENCE_MIN_WORDS = 80;

/** UNCALIBRATED: words at which measured confidence becomes high. */
export const HIGH_CONFIDENCE_MIN_WORDS = 180;

/** UNCALIBRATED: minimum observed words before a section profile is sufficient. */
export const MIN_WORDS_FOR_PROFILE = 150;

/** UNCALIBRATED: target word count when merging adjacent short blocks. */
export const SEGMENT_TARGET_WORDS = 150;

/** UNCALIBRATED: word count above which a block splits at sentence boundaries. */
export const SEGMENT_MAX_WORDS = 250;

/** UNCALIBRATED: maximum characters of segment text in one model batch. */
export const TONE_BATCH_CHAR_BUDGET = 6_000;

/** UNCALIBRATED: maximum segments in one model batch. */
export const TONE_BATCH_MAX_SEGMENTS = 12;

/** UNCALIBRATED: Quick-scope cap on profiled segments. */
export const TONE_MAX_SEGMENTS = 120;

/** UNCALIBRATED: Full-scope cap on profiled segments. */
export const TONE_MAX_SEGMENTS_FULL = 600;

/** UNCALIBRATED: maximum concurrent model calls in the tone pool. */
export const TONE_MAX_CONCURRENCY = 3;

/** UNCALIBRATED: minimum sections before the document baseline can be inferred. */
export const INFER_MIN_SECTIONS = 3;

/** UNCALIBRATED: minimum observed words before the document baseline can be inferred. */
export const INFER_MIN_WORDS = 600;

/** UNCALIBRATED: dominant-word share required to infer a document baseline value. */
export const INFER_DOMINANCE = 0.6;

/** UNCALIBRATED: maximum candidate departures kept per dimension. */
export const TONE_MAX_CANDIDATES_PER_DIMENSION = 20;

/** UNCALIBRATED: maximum candidate departures kept in total. */
export const TONE_MAX_CANDIDATES = 120;

/** UNCALIBRATED: maximum candidates sent to the adjudication stage. */
export const TONE_MAX_ADJUDICATIONS = 24;

/** UNCALIBRATED: maximum evidence spans carried by one tone issue. */
export const TONE_MAX_EVIDENCE_SPANS = 4;

/** UNCALIBRATED: maximum hit spans kept per class in the measured hit view. */
export const TONE_HIT_SPAN_CAP = 3;

/** UNCALIBRATED: maximum measured evidence spans kept per dimension. */
export const TONE_MAX_MEASURED_EVIDENCE = 3;

/** UNCALIBRATED: maximum compared-with spans carried by one tone issue. */
export const TONE_MAX_COMPARED_WITH_SPANS = 2;

/** UNCALIBRATED: maximum verbatim excerpt length from model or text evidence. */
export const TONE_MAX_EXCERPT_CHARS = 160;

/** UNCALIBRATED: maximum characters of one observed segment in an adjudication prompt. */
export const TONE_MAX_ADJUDICATION_SEGMENT_CHARS = 1_200;

/** UNCALIBRATED: maximum characters of each neighbouring context in an adjudication prompt. */
export const TONE_MAX_ADJUDICATION_CONTEXT_CHARS = 300;
