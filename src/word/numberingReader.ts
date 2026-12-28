/**
 * The numbers Word shows, and the cross-references that repeat them (EN-7).
 *
 * Read-only, and optional: every failure costs these checks and never the scan.
 * `null` means Word could not answer, which the screen reports as "not checked";
 * it never means the document has no numbering.
 *
 * `listItemOrNullObject` is used rather than `listItem` because the latter throws
 * for a paragraph outside a list and takes the whole request with it.
 *
 * Requirement sets, from Microsoft's reference: `listItemOrNullObject` and
 * `listOrNullObject` WordApi 1.3; `Body.fields` and `getBookmarkRangeOrNullObject`
 * WordApi 1.4. The manifest asks only for 1.1, so both are checked here.
 */
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import { describeError, logger } from "../shared/utils/logger";
import { supportsRequirementSet } from "../shared/office/requirements";

export type ParagraphNumbering = NonNullable<DocumentNode["numbering"]>;
export type CrossReference = NonNullable<DocumentNode["crossReferences"]>[number];

export interface NumberingRead {
  /** One entry per paragraph; an entry is `null` where Word shows no number. */
  numbering: readonly (ParagraphNumbering | null)[] | null;
  /** Cross-references by paragraph index. */
  crossReferences: ReadonlyMap<number, readonly CrossReference[]> | null;
  /** How many `context.sync()` calls succeeded, for the acquisition's own count. */
  syncs: number;
}

type Sync = () => Promise<void>;

interface Loadable {
  load?: (properties: string | string[]) => unknown;
  isNullObject?: boolean;
}

interface NumberedParagraph extends Loadable {
  uniqueLocalId?: string;
  listItemOrNullObject?: Loadable & { listString?: string; level?: number };
  listOrNullObject?: Loadable & { id?: number };
}

interface TextRange extends Loadable {
  text?: string;
  paragraphs?: { getFirst?: () => NumberedParagraph };
}

interface FieldView {
  code?: string;
  result?: TextRange;
}

interface NumberingHost {
  document: {
    body: { fields?: Loadable & { items?: FieldView[] } };
    getBookmarkRangeOrNullObject?: (name: string) => TextRange;
  };
}

/** A report with more cross-references than this is checked up to the limit and says so. */
const MAX_CROSS_REFERENCES = 1_000;

const REF_FIELD = /^\s*REF\s+([\p{L}_][\p{L}\p{N}_]*)([\s\S]*)$/iu;
/** `\r`, `\n` and `\w` show the target's paragraph number instead of its text. */
const NUMBER_SWITCH = /\\[rnw](?![a-z])/iu;
/** `\p` shows "above" or "below"; `\f` and `\d` build note marks and sequences. */
const OTHER_SWITCH = /\\[pfd](?![a-z])/iu;

async function readParagraphNumbers(
  context: Office.Context,
  paragraphs: readonly NumberedParagraph[],
  sync: Sync,
): Promise<(ParagraphNumbering | null)[] | null> {
  if (!supportsRequirementSet(context, "WordApi", "1.3")) return null;
  try {
    paragraphs.forEach((paragraph) =>
      paragraph.load?.([
        "listItemOrNullObject/listString",
        "listItemOrNullObject/level",
        "listOrNullObject/id",
      ]),
    );
    await sync();
    return paragraphs.map((paragraph) => {
      const item = paragraph.listItemOrNullObject;
      if (item === undefined) throw new Error("listItemOrNullObject was not served");
      if (item.isNullObject === true) return null;
      const label = item.listString?.trim() ?? "";
      if (label === "") return null;
      const list = paragraph.listOrNullObject;
      const listId = list?.isNullObject === true ? undefined : list?.id;
      return {
        label,
        level: typeof item.level === "number" ? item.level : 0,
        ...(typeof listId === "number" ? { listId } : {}),
      };
    });
  } catch (error: unknown) {
    logger.warn("Automatic numbering could not be read", { ...describeError(error) });
    return null;
  }
}

async function readCrossReferences(
  context: Office.Context,
  paragraphs: readonly NumberedParagraph[],
  sync: Sync,
): Promise<Map<number, CrossReference[]> | null> {
  if (!supportsRequirementSet(context, "WordApi", "1.4")) return null;
  const host = context as unknown as NumberingHost;
  const fields = host.document.body.fields;
  if (fields === undefined || host.document.getBookmarkRangeOrNullObject === undefined) return null;
  try {
    fields.load?.(["code", "result/text"]);
    await sync();
    if (!Array.isArray(fields.items)) return null;
    const pending = fields.items.flatMap((field) => {
      const match = REF_FIELD.exec(field.code ?? "");
      const switches = match?.[2] ?? "";
      const result = field.result;
      if (match?.[1] === undefined || result === undefined || OTHER_SWITCH.test(switches))
        return [];
      const target = host.document.getBookmarkRangeOrNullObject?.(match[1]);
      if (target === undefined) return [];
      return [{ result, target, showsNumber: NUMBER_SWITCH.test(switches) }];
    });
    if (pending.length === 0) return new Map();
    if (pending.length > MAX_CROSS_REFERENCES) return null;
    pending.forEach(({ target }) => target.load?.(["text"]));
    await sync();

    const found = pending.flatMap(({ result, target, showsNumber }) => {
      if (target.isNullObject === true) return [];
      const from = result.paragraphs?.getFirst?.();
      const to = target.paragraphs?.getFirst?.();
      if (from === undefined || to === undefined) return [];
      from.load?.(["uniqueLocalId"]);
      to.load?.(["listItemOrNullObject/listString"]);
      return [{ result, target, showsNumber, from, to }];
    });
    await sync();

    const indexById = new Map(paragraphs.map(({ uniqueLocalId }, index) => [uniqueLocalId, index]));
    const byParagraph = new Map<number, CrossReference[]>();
    found.forEach(({ result, target, showsNumber, from, to }) => {
      const index =
        from.uniqueLocalId === undefined ? undefined : indexById.get(from.uniqueLocalId);
      const shown = result.text?.trim() ?? "";
      const item = to.listItemOrNullObject;
      const label = item?.isNullObject === true ? undefined : item?.listString;
      const current = (showsNumber ? label : target.text)?.trim() ?? "";
      if (index === undefined || shown === "" || current === "") return;
      byParagraph.set(index, [...(byParagraph.get(index) ?? []), { shown, current }]);
    });
    return byParagraph;
  } catch (error: unknown) {
    logger.warn("Cross-references could not be read", { ...describeError(error) });
    return null;
  }
}

/** Read both inside the acquisition's own transaction, so indexes match its paragraphs. */
export async function readNumbering(
  context: Office.Context,
  paragraphs: readonly unknown[],
): Promise<NumberingRead> {
  const views = paragraphs as readonly NumberedParagraph[];
  if (views.length === 0) return { numbering: [], crossReferences: new Map(), syncs: 0 };
  let syncs = 0;
  const sync: Sync = async () => {
    await context.sync();
    syncs += 1;
  };
  const numbering = await readParagraphNumbers(context, views, sync);
  const crossReferences = await readCrossReferences(context, views, sync);
  return { numbering, crossReferences, syncs };
}

/** What the diagnostics name as unread, in the vocabulary coverage reports. */
export function unreadNumbering(read: NumberingRead): ("numbering" | "crossReferences")[] {
  return [
    ...(read.numbering === null ? (["numbering"] as const) : []),
    ...(read.crossReferences === null ? (["crossReferences"] as const) : []),
  ];
}

/** The node fields for one paragraph, absent where Word gave nothing. */
export function numberingFields(
  read: NumberingRead,
  index: number,
): Pick<DocumentNode, "numbering" | "crossReferences"> {
  const numbering = read.numbering?.[index];
  const crossReferences = read.crossReferences?.get(index);
  return {
    ...(numbering == null ? {} : { numbering }),
    ...(crossReferences === undefined ? {} : { crossReferences: [...crossReferences] }),
  };
}
