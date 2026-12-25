/**
 * What the host can *read* for style and paragraph formatting.
 *
 * Kept apart from the write flags on `WordCapabilities` on purpose. Desktop Word
 * serves styles through `document.getStyles()` and paragraph layout through
 * `Paragraph.alignment` and its neighbours, while `document.styles` throws and
 * `Range.paragraphFormat` does not exist. Gating reads on the write probes left
 * every style check silent on a host that could serve them. A `true` here never
 * authorises `applyStyle` or `setParagraphFormat`.
 *
 * Non-destructive, like every probe (ADR-0012).
 */
import { runInWord } from "../shared/office/officeHelpers";

export interface ReadCapabilities {
  supportsStyleRead?: boolean;
  supportsParagraphFormatRead?: boolean;
}

interface LoadableCollection {
  load?: (properties: string) => void;
  items?: unknown;
}

async function loads(
  select: (context: Office.Context) => unknown,
  properties: string,
): Promise<boolean> {
  try {
    const result = await runInWord(async (context) => {
      const collection = select(context) as LoadableCollection | undefined;
      if (typeof collection?.load !== "function") return false;
      collection.load(properties);
      await context.sync();
      return Array.isArray(collection.items);
    });
    return result === true;
  } catch {
    return false;
  }
}

export async function probeReadCapabilities(): Promise<ReadCapabilities> {
  return {
    supportsStyleRead: await loads(
      (context) => (context.document as { getStyles?: () => unknown }).getStyles?.(),
      "items",
    ),
    supportsParagraphFormatRead: await loads(
      (context) => context.document.body.paragraphs,
      "items/alignment",
    ),
  };
}
