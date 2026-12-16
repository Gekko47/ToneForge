/**
 * Incremental run identity helper.
 *
 * Boundary rule: analysis/ may import only core/domain and shared/utils.
 * No Office, AI, or UI imports.
 *
 * The unused dirty-node/merge/rescan helpers were removed per the S08 review:
 * the observer replaces findings per accepted scan instead of merging them.
 */

import { v4 as uuidv4 } from "uuid";

/** Create a fresh run identifier with an associated document version. */
export function createRunId(documentVersion: string): { runId: string; documentVersion: string } {
  return { runId: uuidv4(), documentVersion };
}
