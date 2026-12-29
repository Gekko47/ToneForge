/** The fingerprint of the document's text, for a fraction of the cost of a snapshot. */
import { runInWord } from "../shared/office/officeHelpers";
import { hashDocument, readBodyTextIn } from "./documentReader";

/** The same hash a report carries as `documentIdentity.contentHash`. */
export function currentContentHash(): Promise<string> {
  return runInWord(async (context) => hashDocument(await readBodyTextIn(context)));
}
