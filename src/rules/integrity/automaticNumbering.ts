/**
 * EN-7: breaks in the numbers Word shows beside headings and paragraphs.
 *
 * Local, profile-free and report-only: changing one list can renumber the report, so
 * the author repairs it in Word. Each finding names the place and a likely cause.
 *
 * Two kinds of number are followed. A number with parts ("4.12") belongs to its
 * section, wherever Word stored the list. A single one ("3", "(a)") is followed only
 * inside its own Word list and under the same parent, because lists that start again
 * are normal. Separate lists, appendices and a list quoted inside a section are quiet.
 */
import { v4 as uuidv4 } from "uuid";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import { excludedFromConsistency } from "../protection";
import {
  missingBetween,
  parseNumberLabel,
  stepBetween,
  typedLabelOf,
  type NumberLabel,
} from "./numberLabels";
import { sourceSpan } from "./referencePatterns";

export const AUTOMATIC_NUMBERING_RULE_ID = "integrity/automaticNumbering";
export const AUTOMATIC_NUMBERING_CATEGORY = "integrity.numbering";
export const AUTOMATIC_NUMBERING_CORRECTION_REASON =
  "Changing one number can renumber the report, so repair it in Word.";

type NumberingFinding = Finding & { readonly kind: "deterministic" };

interface Item {
  readonly node: DocumentNode;
  readonly order: number;
  readonly label: NumberLabel;
  readonly shown: string;
  readonly level: number;
  readonly listId: number | undefined;
}

interface Sequence {
  readonly items: Item[];
  readonly lists: Set<number | undefined>;
}

const APPENDIX_RE = /^\s*(?:appendix|annex|schedule|exhibit)\b/iu;
const TOC_ENTRY_RE = /\t\d+\s*$/u;
const FIELD_ERROR_RE =
  /Error!\s*(?:Reference source not found|Bookmark not defined|No text of specified style in document|No bookmark name given)\.?/giu;
/** Styles used for many kinds of paragraph, so sharing one proves nothing. */
const GENERAL_STYLES: ReadonlySet<string> = new Set([
  "",
  "normal",
  "list paragraph",
  "body text",
  "no spacing",
]);

function finding(
  node: DocumentNode,
  at: { readonly start: number; readonly end: number },
  text: { readonly message: string; readonly explanation?: string; readonly key: string },
): NumberingFinding | null {
  const span = sourceSpan(node);
  if (span === null || at.start === at.end) return null;
  const evidence = (node.text ?? "").slice(at.start, at.end);
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: AUTOMATIC_NUMBERING_CATEGORY,
    range: { start: span.start + at.start, end: span.start + at.end, unit: "character" },
    message: text.message,
    severity: "warning",
    evidence: evidence.slice(0, 120),
    confidence: 1,
    ruleId: AUTOMATIC_NUMBERING_RULE_ID,
    nodeIds: [node.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: evidence,
    ...(text.explanation === undefined ? {} : { explanation: text.explanation }),
    deterministic: {
      profilePath: AUTOMATIC_NUMBERING_CATEGORY,
      occurrenceGroupKey: `${AUTOMATIC_NUMBERING_RULE_ID}|${text.key}`,
      classification: "possible_inconsistency",
      correctionAvailable: false,
      correctionReason: AUTOMATIC_NUMBERING_CORRECTION_REASON,
    },
  };
}

const wholeOf = (node: DocumentNode) => ({ start: 0, end: (node.text ?? "").length });

/** Each numbered paragraph under the key its number is followed in. */
function collectItems(
  nodes: readonly DocumentNode[],
  styleOf: (node: DocumentNode) => string,
): { readonly sectioned: Map<string, Item[]>; readonly single: Map<string, Item[]> } {
  const sectioned = new Map<string, Item[]>();
  const single = new Map<string, Item[]>();
  const parents = new Map<string, number>();
  let appendix = 0;
  const add = (map: Map<string, Item[]>, key: string, item: Item): void => {
    const items = map.get(key);
    if (items === undefined) map.set(key, [item]);
    else items.push(item);
  };
  nodes.forEach((node, order) => {
    const shown = node.numbering?.label ?? "";
    const headed = node.type === "heading" || /^(?:heading|appendix|title)/iu.test(styleOf(node));
    if (APPENDIX_RE.test(shown) || (headed && APPENDIX_RE.test(node.text ?? ""))) {
      appendix += 1;
      return;
    }
    const label = parseNumberLabel(shown);
    if (label === null || node.numbering === undefined) return;
    const { level, listId } = node.numbering;
    const item: Item = { node, order, label, shown, level, listId };
    if (label.prefix !== "") add(sectioned, `${appendix}|${label.prefix}`, item);
    if (listId === undefined) return;
    if (label.prefix === "") {
      const parent = level === 0 ? 0 : (parents.get(`${listId}|${level - 1}`) ?? 0);
      add(single, `${appendix}|${listId}|${level}|${parent}`, item);
    }
    parents.set(`${listId}|${level}`, order + 1);
  });
  return { sectioned, single };
}

/**
 * Split one section's numbers into the section's own run and any separate lists.
 *
 * A list that starts at 1 after the section has begun is separate, unless the section
 * never resumes and the paragraphs share a style: then it is the section, restarted.
 */
function splitSequences(
  items: readonly Item[],
  styleOf: (node: DocumentNode) => string,
): Sequence[] {
  const main: Sequence = { items: [], lists: new Set() };
  const others = new Map<number, Sequence>();
  items.forEach((item) => {
    const own = item.listId === undefined ? undefined : others.get(item.listId);
    if (own !== undefined) {
      own.items.push(item);
      return;
    }
    const starts = [...item.label.values.values()].includes(1);
    if (
      main.items.length > 0 &&
      starts &&
      item.listId !== undefined &&
      !main.lists.has(item.listId)
    ) {
      others.set(item.listId, { items: [item], lists: new Set([item.listId]) });
      return;
    }
    main.items.push(item);
    main.lists.add(item.listId);
  });
  const separate: Sequence[] = [];
  others.forEach((sequence) => {
    const last = main.items.at(-1);
    const first = sequence.items[0];
    const continues =
      last !== undefined &&
      first !== undefined &&
      last.order < first.order &&
      last.level === first.level &&
      styleOf(last.node) === styleOf(first.node);
    if (continues) main.items.push(...sequence.items);
    else separate.push(sequence);
  });
  return [main, ...separate];
}

function sequenceFindings(
  sequence: Sequence,
  typed: ReadonlySet<string>,
  fromStart: boolean,
): (NumberingFinding | null)[] {
  const findings: (NumberingFinding | null)[] = [];
  let previous: Item | null = null;
  sequence.items.forEach((item) => {
    const before: Item | null = previous;
    previous = item;
    const report = (key: string, message: string, explanation: string): void => {
      findings.push(
        finding(item.node, wholeOf(item.node), {
          key: `${key}:${item.label.display}:${item.order}`,
          message,
          explanation,
        }),
      );
    };
    const step = before === null ? "gap" : stepBetween(before.label, item.label);
    if (before === null && !fromStart) return;
    const from = before?.shown;
    if (step === "gap") {
      const missing = missingBetween(before?.label ?? null, item.label);
      if (missing.length === 0 || missing.some((label) => typed.has(label))) return;
      const first = missing[0] ?? "";
      const names = missing.length === 1 ? first : `${first} to ${missing.at(-1) ?? ""}`;
      report(
        "skipped",
        from === undefined
          ? `Numbering starts at ${item.shown}, so ${names} is missing.`
          : `Numbering goes from ${from} to ${item.shown}, so ${names} is missing.`,
        "A paragraph may have lost its number, or this list may start at a set number.",
      );
    } else if (step === "same") {
      report(
        "repeated",
        `Number ${item.shown} is used twice.`,
        "One of the two paragraphs may belong to a separate list in Word.",
      );
    } else if (sequence.lists.size > 0 && (step === "restart" || step === "back")) {
      report(
        "restarted",
        `Numbering goes back from ${from ?? ""} to ${item.shown}.`,
        "The list may have been restarted here. In Word, use Continue Numbering.",
      );
    }
  });
  return findings;
}

/** Typed numbers among automatic ones, and a paragraph that lost its number. */
function neighbourFindings(
  nodes: readonly DocumentNode[],
  styleOf: (node: DocumentNode) => string,
): (NumberingFinding | null)[] {
  const flowing = nodes.filter(
    (node) =>
      (node.type === "paragraph" || node.type === "listItem" || node.type === "heading") &&
      node.protectionReason === undefined &&
      (node.text ?? "").trim() !== "",
  );
  const parsed = flowing.map((node) => parseNumberLabel(node.numbering?.label ?? ""));
  return flowing.map((node, index) => {
    const text = node.text ?? "";
    if (TOC_ENTRY_RE.test(text)) return null;
    const typed = typedLabelOf(text);
    const own = parsed[index] ?? null;
    if (own !== null) {
      if (typed === null || typed !== own.display || own.prefix === "") return null;
      return finding(
        node,
        { start: text.indexOf(typed), end: text.indexOf(typed) + typed.length },
        {
          key: `typed:${typed}:${index}`,
          message: `Number ${typed} is typed as well as added by Word.`,
          explanation: "Delete the typed number so that it shows once.",
        },
      );
    }
    const label = typed === null ? null : parseNumberLabel(typed);
    if (typed !== null && label !== null) {
      const isNear = (other: NumberLabel | null | undefined, after: boolean): boolean =>
        other != null &&
        other.prefix === label.prefix &&
        stepBetween(after ? label : other, after ? other : label) === "next";
      const near =
        label.prefix === ""
          ? isNear(parsed[index - 1], false)
          : isNear(
              parsed
                .slice(0, index)
                .reverse()
                .find((other) => other?.prefix === label.prefix),
              false,
            ) ||
            isNear(
              parsed.slice(index + 1).find((other) => other?.prefix === label.prefix),
              true,
            );
      if (!near) return null;
      const start = text.indexOf(typed);
      return finding(
        node,
        { start, end: start + typed.length },
        {
          key: `typed:${typed}:${index}`,
          message: `Number ${typed} is typed, but the numbers around it are automatic.`,
          explanation: "It will not change when paragraphs are added or removed.",
        },
      );
    }
    const before = parsed[index - 1];
    const after = parsed[index + 1];
    const previous = flowing[index - 1];
    const next = flowing[index + 1];
    if (before == null || after == null || previous === undefined || next === undefined)
      return null;
    const style = styleOf(node).trim().toLowerCase();
    if (
      GENERAL_STYLES.has(style) ||
      styleOf(previous).trim().toLowerCase() !== style ||
      styleOf(next).trim().toLowerCase() !== style ||
      before.prefix !== after.prefix ||
      stepBetween(before, after) !== "next"
    ) {
      return null;
    }
    return finding(node, wholeOf(node), {
      key: `unnumbered:${before.display}:${index}`,
      message: `This paragraph has no number, between ${before.display} and ${after.display}.`,
      explanation: "It has the same style as its neighbours, so its number may have been removed.",
    });
  });
}

function normalised(text: string): string {
  return text
    .replace(/\s+/gu, " ")
    .replace(/[.:)\s]+$/u, "")
    .replace(/^[(\s]+/u, "")
    .toLowerCase();
}

/** Fields that show an old number, and fields Word could not resolve. */
function crossReferenceFindings(node: DocumentNode): (NumberingFinding | null)[] {
  const text = node.text ?? "";
  const errors = [...text.matchAll(FIELD_ERROR_RE)].map((match) =>
    finding(
      node,
      { start: match.index, end: match.index + match[0].length },
      {
        key: `field:${match.index}`,
        message: "This cross-reference points at something that no longer exists.",
        explanation: "Insert the cross-reference again in Word.",
      },
    ),
  );
  const stale = (node.crossReferences ?? []).map(({ shown, current }) => {
    const [seen, now] = [normalised(shown), normalised(current)];
    // A field may show part of a number, or the number with its section before it.
    if (
      !/\d|^\(?[a-z]{1,5}\)$/iu.test(shown) ||
      seen === now ||
      seen.endsWith(now) ||
      now.endsWith(seen)
    )
      return null;
    // A long target is a heading or passage quoted by the field, not a number.
    if (shown.length > 40 || current.length > 40) return null;
    const start = text.indexOf(shown);
    const at = start < 0 ? wholeOf(node) : { start, end: start + shown.length };
    return finding(node, at, {
      key: `stale:${seen}:${now}`,
      message: `This cross-reference shows ${shown}, but its target is now ${current}.`,
      explanation: "Select the report and press F9 in Word to update cross-references.",
    });
  });
  return [...errors, ...stale];
}

/** Rule entry point used by the deterministic registry. */
export function findAutomaticNumberingIssues(
  examinedNodes: readonly DocumentNode[],
  styles: ReadonlyMap<string, string> = new Map(),
): NumberingFinding[] {
  const styleOf = (node: DocumentNode): string => styles.get(node.nodeId) ?? "";
  const nodes = examinedNodes.filter(
    (node) => !excludedFromConsistency(node) && !/^toc\b/iu.test(styleOf(node)),
  );
  const references = nodes.flatMap(crossReferenceFindings);
  if (!nodes.some((node) => node.numbering !== undefined)) return keep(references);
  const typed = new Set(
    nodes.flatMap((node) => {
      const label = TOC_ENTRY_RE.test(node.text ?? "") ? null : typedLabelOf(node.text ?? "");
      return label === null ? [] : [label];
    }),
  );
  const { sectioned, single } = collectItems(nodes, styleOf);
  const numbered = [
    ...[...sectioned.values()].flatMap((items) =>
      splitSequences(items, styleOf).flatMap((sequence, index) =>
        sequenceFindings(sequence, typed, index === 0),
      ),
    ),
    ...[...single.values()].flatMap((items) =>
      sequenceFindings({ items, lists: new Set() }, typed, false),
    ),
  ];
  return keep([...numbered, ...neighbourFindings(nodes, styleOf), ...references]);
}

function keep(findings: readonly (NumberingFinding | null)[]): NumberingFinding[] {
  return findings
    .filter((item): item is NumberingFinding => item !== null)
    .sort((left, right) => left.range.start - right.range.start);
}
