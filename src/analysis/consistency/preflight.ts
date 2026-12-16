/**
 * Preflight (R7, original §32).
 *
 * What the user is shown before a run starts, measured from the document
 * rather than guessed. The counts are the ones the run will actually use:
 * `previewStatements` is the same splitter the engine segments with, so the
 * preflight counts the document that will be reviewed, not a different one.
 *
 * The redaction list is explicit and truthful about the current engine: there
 * is no class-level redaction of the document text. Without the per-run
 * unredacted opt-out, extraction does not run and nothing is sent to the
 * provider. With it, exact statement text is sent and the list says so plainly.
 * A user cannot consent to sending text they were not told would be sent.
 */

import { previewStatements } from "./indexedEngine";

export interface ConsistencyPreflight {
  /** Words the extraction pass will process. */
  readonly approximateWords: number;
  /** Statements the run will segment. */
  readonly statementCount: number;
  /** The per-subject cap the run will honour. */
  readonly maxPerSubject: number;
  /** The decision-model budget the run will honour. */
  readonly maxAdjudications: number;
  /** True when exact statement text will be sent to the provider. */
  readonly allowUnredacted: boolean;
  /** What is withheld from the provider, or a statement that nothing is. */
  readonly redactionList: readonly string[];
}

export interface PreflightInput {
  readonly text: string;
  readonly maxPerSubject: number;
  readonly maxAdjudications: number;
  readonly allowUnredacted: boolean;
}

/**
 * What is withheld for a given opt-out state.
 *
 * The single source of truth for the redaction list, shared by `buildPreflight`
 * and the preflight UI's per-run toggle so the two can never disagree about
 * what a run will send. With the opt-out, nothing is withheld and the list says
 * so. Without it, the engine has no class-level redaction: it withholds the
 * whole document by not running extraction at all.
 */
export function redactionListFor(allowUnredacted: boolean): readonly string[] {
  return allowUnredacted
    ? ["Nothing is withheld: this run sends exact statement text to the provider."]
    : [
        "All document text: no class-level redaction is implemented, so extraction does not run and nothing is sent unless you opt out of redaction for this run.",
      ];
}

/**
 * Measure the document and describe what the run will do.
 *
 * The engine does not persist a review session in production, so there is no
 * storage note to show. Claiming a temporary encrypted store or a TTL here
 * would describe wiring that does not exist.
 */
export function buildPreflight(input: PreflightInput): ConsistencyPreflight {
  const approximateWords = input.text.split(/\s+/).filter((word) => word.length > 0).length;
  return {
    approximateWords,
    statementCount: previewStatements(input.text).length,
    maxPerSubject: input.maxPerSubject,
    maxAdjudications: input.maxAdjudications,
    allowUnredacted: input.allowUnredacted,
    redactionList: redactionListFor(input.allowUnredacted),
  };
}
