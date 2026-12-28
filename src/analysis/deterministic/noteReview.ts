/** Runs the note check once per scan, for its findings and for its counts (EN-6). */
import { checkNotes, type NoteCheck } from "../../rules/integrity/notes/noteCheck";
import type { AnalysisContext } from "../analysisContext";
import type { NoteCoverage } from "./contracts";

const checked = new WeakMap<object, NoteCheck>();

function checkOnce({ notes, nodes }: AnalysisContext): NoteCheck {
  if (notes == null) return { results: [], findings: [] };
  const known = checked.get(notes);
  if (known !== undefined) return known;
  const check = checkNotes(notes, nodes);
  checked.set(notes, check);
  return check;
}

export const noteFindings = (context: AnalysisContext): NoteCheck["findings"][number][] => [
  ...checkOnce(context).findings,
];

export function noteCoverage(context: AnalysisContext): NoteCoverage {
  const { results } = checkOnce(context);
  const count = (outcome: string): number => results.filter((r) => r.outcome === outcome).length;
  return {
    status: context.notes === undefined ? "off" : context.notes === null ? "unavailable" : "read",
    read: results.length,
    matches: count("matches"),
    differs: count("differs"),
    unclear: count("unclear"),
    unidentified: results.filter(({ type }) => type === "unidentified").length,
    explanations: results.flatMap(({ note: { kind, index, text }, explains }) =>
      explains === undefined ? [] : [{ kind, index, text, sentence: explains }],
    ),
  };
}
