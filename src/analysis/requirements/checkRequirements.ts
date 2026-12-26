/**
 * Whether a report contains what the chosen rules ask for (SB-18). No AI.
 *
 * It says "found" with the passage, or "not found" with the rule. It never says that a
 * report complies: only a person can judge whether a passage is enough.
 */
import type { ReportRuleSet } from "../../core/domain/reportRules";
import type { DocumentStructure, StructuralBlock } from "../structure/types";
import { REQUIREMENTS, RULE_SOURCES, type Requirement } from "./rules";

export type RequirementState =
  | "found"
  /** The rule sets out the wording, and the report's is not the same. */
  | "differs"
  | "notFound"
  /** Not found, and needed only in a case the author must judge. */
  | "mayNotApply";

export interface RequirementPlace {
  readonly text: string;
  readonly nodeId: string;
  readonly start: number;
  readonly end: number;
}

export interface RequirementResult {
  readonly id: string;
  readonly label: string;
  /** "Practice Direction 35 (England and Wales), 3.2(1)". */
  readonly rules: readonly string[];
  readonly state: RequirementState;
  readonly onlyIf?: string;
  readonly place?: RequirementPlace;
  /** The set wording that was not found. */
  readonly missing?: readonly string[];
}

const NOT_THE_REPORT = new Set(["header", "footer", "footnote", "endnote", "comment"]);
const isReadable = ({ kind, text }: StructuralBlock): boolean =>
  text.trim() !== "" && !NOT_THE_REPORT.has(kind);
/** A contents page names every section and answers nothing. */
const isContents = ({ eligibility }: StructuralBlock): boolean =>
  eligibility.reasons.some((reason) => /^style:toc/i.test(reason));

const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const placeOf = ({
  text,
  nodeId,
  documentStart,
  documentEnd,
}: StructuralBlock): RequirementPlace => ({
  text,
  nodeId,
  start: documentStart,
  end: documentEnd,
});

function checkForm(
  form: readonly string[],
  blocks: readonly StructuralBlock[],
): Pick<RequirementResult, "state" | "place" | "missing"> {
  const whole = ` ${blocks.map(({ text }) => plain(text)).join(" ")} `;
  const missing = form.filter((sentence) => !whole.includes(` ${plain(sentence)} `));
  if (missing.length === form.length) return { state: "notFound" };
  const present = form.find((sentence) => !missing.includes(sentence)) ?? "";
  const start = plain(present).split(" ").slice(0, 8).join(" ");
  const at = blocks.find(({ text }) => plain(text).includes(start));
  return {
    state: missing.length === 0 ? "found" : "differs",
    ...(at === undefined ? {} : { place: placeOf(at) }),
    ...(missing.length === 0 ? {} : { missing }),
  };
}

/** The statement of truth says that the report makes this clear. It does not itself do so. */
const SET_WORDING = REQUIREMENTS.flatMap(({ form = [] }) => form.map(plain));
const isSetWording = (text: string): boolean => {
  const own = plain(text);
  return SET_WORDING.some((sentence) => own.includes(sentence) || sentence.includes(own));
};

function find(
  { id, heading, words, all, form }: Requirement,
  blocks: readonly StructuralBlock[],
): Pick<RequirementResult, "state" | "place" | "missing"> {
  if (form !== undefined) return checkForm(form, blocks);
  if (all !== undefined) {
    const places = all.map((pattern) => blocks.find(({ text }) => pattern.test(text)));
    const [first] = places;
    return first === undefined || places.includes(undefined)
      ? { state: "notFound" }
      : { state: "found", place: placeOf(first) };
  }
  const said = blocks.find(
    ({ kind, text }) =>
      kind !== "heading" &&
      words?.test(text) === true &&
      !(id === "knowledge" && isSetWording(text)),
  );
  // A heading counts only with something under it.
  const headed = blocks.find(
    ({ kind, text }, index) =>
      kind === "heading" &&
      heading?.test(text) === true &&
      blocks[index + 1] !== undefined &&
      blocks[index + 1]?.kind !== "heading",
  );
  const at = said ?? headed;
  return at === undefined ? { state: "notFound" } : { state: "found", place: placeOf(at) };
}

export function checkRequirements(
  structure: DocumentStructure,
  chosen: readonly ReportRuleSet[],
): RequirementResult[] {
  const blocks = structure.blocks.filter((block) => isReadable(block) && !isContents(block));
  return REQUIREMENTS.flatMap((requirement): RequirementResult[] => {
    const rules = chosen.flatMap((set) => {
      const paragraph = requirement.rules[set];
      return paragraph === undefined ? [] : [`${RULE_SOURCES[set].name}, ${paragraph}`];
    });
    if (rules.length === 0) return [];
    const { id, label, onlyIf, when } = requirement;
    const result = find(requirement, blocks);
    const needed = when !== undefined && blocks.some(({ text }) => when.test(text));
    const state =
      result.state === "notFound" && onlyIf !== undefined && !needed ? "mayNotApply" : result.state;
    return [{ id, label, rules, ...result, state, ...(onlyIf === undefined ? {} : { onlyIf }) }];
  });
}
