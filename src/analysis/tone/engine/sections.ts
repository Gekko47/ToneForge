/** Classify every section of the shared structure by purpose, parents first. */
import type { DocumentStructure, SectionFunction } from "../../structure/types";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ToneReport } from "../contracts/report";
import { valueWords } from "../presentation/labels";
import { classifySection, type SectionClassification } from "../sections/classifySection";

export interface ClassifiedSections {
  readonly sections: ToneReport["sections"];
  /** Section ids the local patterns could not name. */
  readonly needsModel: ReadonlySet<string>;
}

/** What the author says a section is for, by its headings from the outermost in. */
export type SectionPurposes = Readonly<Record<string, SectionFunction>>;
export const purposeKey = (section: { readonly path: readonly string[]; readonly title: string }) =>
  [...section.path, section.title].join("\n");

export function classifyStructure(
  structure: DocumentStructure,
  corrected: SectionPurposes = {},
): ClassifiedSections {
  const known = new Map<string, SectionClassification>();
  const words = new Map(
    structure.blocks.map((block) => [block.nodeId, block.text.split(/\s+/).filter(Boolean).length]),
  );
  const needsModel = new Set<string>();
  const sections = structure.sections.map((section, index) => {
    const parent = section.parentId === null ? undefined : known.get(section.parentId);
    const own = corrected[purposeKey(section)];
    const read = classifySection({
      title: section.level === 0 ? "" : section.title,
      index,
      sectionCount: structure.sections.length,
      level: section.level,
      wordCount: section.blockIds.reduce((total, id) => total + (words.get(id) ?? 0), 0),
      ...(parent === undefined ? {} : { parent }),
    });
    const result: SectionClassification =
      own === undefined
        ? read
        : { function: own, origin: "author", needsModelClassification: false };
    known.set(section.id, result);
    if (result.needsModelClassification) needsModel.add(section.id);
    return {
      id: section.id,
      heading: section.title,
      level: section.level,
      path: section.path,
      function: result.function,
      functionOrigin: result.origin,
      differsIn: [],
      assessed: false,
      observedTone: [],
    };
  });
  return { sections, needsModel };
}

/** The dimensions a reader recognises as "tone": stance, formality and firmness. */
const HEADLINE_DIMENSIONS: readonly ToneDimensionId[] = ["T1", "T3", "T5"];
const MAX_TONE_WORDS = 3;

/** One plain word for each manner of writing, where its name is two. */
const STANCE_WORDS: Readonly<Record<string, string>> = {
  neutral_objective: "neutral",
  cautious_reserved: "cautious",
  persuasive_advocacy: "persuasive",
  advisory_recommendatory: "advisory",
  conversational_informal: "conversational",
  critical_evaluative: "critical",
  empathetic_supportive: "supportive",
};

export function describeTone(
  entries: Iterable<{ readonly dimension: ToneDimensionId; readonly value: unknown }>,
): string[] {
  const list = [...entries];
  const words = HEADLINE_DIMENSIONS.flatMap((dimension) => {
    const entry = list.find(
      (item) => item.dimension === dimension && typeof item.value === "string",
    );
    return entry === undefined
      ? []
      : [STANCE_WORDS[entry.value as string] ?? valueWords(entry.value as string)];
  });
  return [...new Set(words)].slice(0, MAX_TONE_WORDS);
}
