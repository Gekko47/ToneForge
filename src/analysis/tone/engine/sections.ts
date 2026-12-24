/** Classify every section of the shared structure by purpose, parents first. */
import type { DocumentStructure } from "../../structure/types";
import type { ToneReport } from "../contracts/report";
import { classifySection, type SectionClassification } from "../sections/classifySection";

export interface ClassifiedSections {
  readonly sections: ToneReport["sections"];
  /** Section ids the local patterns could not name. */
  readonly needsModel: ReadonlySet<string>;
}

export function classifyStructure(structure: DocumentStructure): ClassifiedSections {
  const known = new Map<string, SectionClassification>();
  const words = new Map(
    structure.blocks.map((block) => [block.nodeId, block.text.split(/\s+/).filter(Boolean).length]),
  );
  const needsModel = new Set<string>();
  const sections = structure.sections.map((section, index) => {
    const parent = section.parentId === null ? undefined : known.get(section.parentId);
    const result = classifySection({
      title: section.level === 0 ? "" : section.title,
      index,
      sectionCount: structure.sections.length,
      level: section.level,
      wordCount: section.blockIds.reduce((total, id) => total + (words.get(id) ?? 0), 0),
      ...(parent === undefined ? {} : { parent }),
    });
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
    };
  });
  return { sections, needsModel };
}
