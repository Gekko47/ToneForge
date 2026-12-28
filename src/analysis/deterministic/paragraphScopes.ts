import type { AnalysisContext } from "../analysisContext";
import type { LanguageCheckOptions } from "../../rules/language";

/**
 * The style and section each paragraph belongs to. Heading case and any preferred term
 * limited to a style or a section read nothing without them.
 */
export function paragraphScopes({
  nodes,
  formatting,
}: AnalysisContext): Pick<LanguageCheckOptions, "styleByStart" | "sectionHeads"> {
  const styles = new Map(formatting.paragraphs.map(({ index, styleName }) => [index, styleName]));
  const styleByStart = new Map<number, string>();
  const sectionHeads: { start: number; text: string }[] = [];
  nodes.forEach(({ type, text = "", sourceRange }) => {
    const { paragraphIndex, startOffset: start } = sourceRange ?? {};
    if (paragraphIndex === undefined || start === undefined || text === "") return;
    const heading = type === "heading";
    if (heading) sectionHeads.push({ start, text });
    // A heading's own name may be in another language; what it is has been settled.
    const style = styles.get(paragraphIndex);
    const known = style !== undefined && /^(?:heading|title|subtitle)\b/iu.test(style);
    styleByStart.set(start, heading && !known ? "Heading" : (style ?? "Normal"));
  });
  return { styleByStart, sectionHeads };
}
