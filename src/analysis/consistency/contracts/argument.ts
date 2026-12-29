/** How the report's questions, opinions, reasons and assumptions fit together (ADR-0189). */
import { z } from "zod";

export const ARGUMENT_CHECKS = [
  "unanswered",
  "noBasis",
  "strength",
  "denial",
  "assumptionChanged",
  "assumptionDropped",
  "outsideScope",
  "scenarioDropped",
  "windows",
  "programme",
  "method",
  "versions",
  "noteMeaning",
] as const;
export type ArgumentCheck = (typeof ARGUMENT_CHECKS)[number];

/** Exact words, and where they are in the text that was reviewed. */
export const ArgumentPlaceSchema = z.object({
  text: z.string().min(1),
  /** With the sentence before it, where the words alone do not say what they are about. */
  inContext: z.string().optional(),
  section: z.string(),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
  /** Shown beside the finding, not questioned by it. */
  compared: z.boolean().optional(),
  /** Set when the words are in a note, which has no place in the text. */
  note: z
    .object({ kind: z.enum(["footnote", "endnote"]), index: z.number().int().min(0) })
    .optional(),
});
export type ArgumentPlace = z.infer<typeof ArgumentPlaceSchema>;

export const ArgumentFindingSchema = z.object({
  /** Stable while the words stay the same. */
  key: z.string().min(1),
  check: z.enum(ARGUMENT_CHECKS),
  priority: z.enum(["high", "medium", "low"]),
  headline: z.string().min(1),
  summary: z.string().min(1),
  whyItMatters: z.string().min(1),
  places: z.array(ArgumentPlaceSchema).min(1),
  /** Set when code read it from the words, with no answer from a model. */
  readFrom: z.literal("words").optional(),
  /** Set when a second model, asked about such a finding, did not agree. */
  unconfirmed: z.literal(true).optional(),
});
export type ArgumentFinding = z.infer<typeof ArgumentFindingSchema>;

export const AskedQuestionSchema = z.object({
  /** The finding's key when no answer was found. */
  key: z.string().min(1),
  place: ArgumentPlaceSchema,
  answers: z.array(ArgumentPlaceSchema),
  /** `unknown` when the AI gave no usable reply, or part of the report was not read. */
  state: z.enum(["answered", "notFound", "unknown"]),
});
export type AskedQuestion = z.infer<typeof AskedQuestionSchema>;

export const ListedAssumptionSchema = z.object({
  key: z.string().min(1),
  place: ArgumentPlaceSchema,
  source: z.enum(["instructed", "own"]),
  reliedOn: z.array(ArgumentPlaceSchema),
  /** False when the AI gave no usable reply, or part of the report was not read. */
  known: z.boolean(),
});
export type ListedAssumption = z.infer<typeof ListedAssumptionSchema>;

export const ArgumentReportSchema = z.object({
  findings: z.array(ArgumentFindingSchema),
  questions: z.array(AskedQuestionSchema),
  assumptions: z.array(ListedAssumptionSchema),
  /** Opinions whose reasons were looked for. */
  opinions: z.number().int().min(0),
  /** Notes held against the sentence they explain, of those sent. */
  notes: z.object({ sent: z.number().int().min(0), compared: z.number().int().min(0) }),
});
export type ArgumentReport = z.infer<typeof ArgumentReportSchema>;
