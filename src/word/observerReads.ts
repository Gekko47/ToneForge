/** The observer's text check, timed. Separate so `documentObserver.ts` does not grow. */
import { timed } from "../shared/utils/stepTimer";
import { readBodyTextViews as read, type BodyTextViews } from "./documentReader";

export { hashDocument } from "./documentReader";

export function readBodyTextViews(context: Office.Context): Promise<BodyTextViews> {
  return timed("3 text check", () => read(context));
}
