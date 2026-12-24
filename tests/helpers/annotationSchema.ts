/**
 * One annotated document for calibration (Batch 59). It holds no document
 * text: passages are named by location ids the annotator and the recorded run
 * share, and the document itself is identified by its hash.
 */
import { z } from "zod";

const Engine = z.enum(["style", "tone", "substance"]);
const Severity = z.enum(["informational", "low", "medium", "high"]);
const Id = z.string().trim().min(1);

const Finding = z
  .object({ engine: Engine, category: Id, severity: Severity, location: Id })
  .strict();

export const ExpectedFindingSchema = Finding;

export const PredictedFindingSchema = Finding.extend({
  /** Substance confidence tier or Tone surface tier, as the engine reported it. */
  tier: Id.optional(),
  /** Set for a Substance finding the pane presents as a conflict. */
  presentedAsConflict: z.boolean().optional(),
}).strict();

export const AnnotatedDocumentSchema = z
  .object({
    textHash: Id,
    /** Document context, for example "expert report" or "legal submission". */
    context: Id,
    annotator: Id,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** True for invented fixtures, which measure the harness and nothing else. */
    synthetic: z.boolean(),
    /** A document with nothing to find: every finding on it is a false alarm. */
    benign: z.boolean(),
    sectionFunctions: z.record(z.string(), Id).default({}),
    /** Passages that vary on purpose and should not be flagged. */
    intentionalVariation: z.array(z.object({ location: Id, label: Id }).strict()),
    expected: z.array(ExpectedFindingSchema),
    run: z
      .object({
        provider: Id,
        model: Id,
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        findings: z.array(PredictedFindingSchema),
      })
      .strict(),
  })
  .strict();

export type AnnotatedDocument = z.infer<typeof AnnotatedDocumentSchema>;
export type ExpectedFinding = z.infer<typeof ExpectedFindingSchema>;
export type PredictedFinding = z.infer<typeof PredictedFindingSchema>;
