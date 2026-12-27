/** Works a note's sum out again, and says what it shows as the answer. */
import type { Span } from "../referencePatterns";
import { figuresIn, type Figure } from "./figures";

export interface Sum extends Span {
  readonly result: Figure;
  /** Null where the sum cannot be read one way only. */
  readonly worked: number | null;
  readonly tolerance: number;
}

type Operator = "+" | "-" | "*" | "/";

/** Words such as "per week" or "cranes" may stand between a number and the sign. */
const WORDS = String.raw`(?:\s+(?!at\b|comes\b|amounts\b|equals\b|being\b|giving\b|gives\b|makes\b|making\b|namely\b|totals?\b)(?:[\p{L}²³]+\.?|per)){0,4}`;
const BETWEEN = new RegExp(
  `^(\\)*)${WORDS}(\\)*)\\s*(\\+|×|\\*|÷|x(?=\\s|$)|(?<=\\s)[\\-−–/](?=\\s)|\\b(?:plus|minus|less|times|multiplied by|divided by)\\b|of\\b|on\\b|at\\b)(?:\\s+(?:an?|the)\\s+(?:\\p{L}+\\s+)?rate\\s+of\\b)?\\s*(?:the\\s+)?(\\(*)$`,
  "iu",
);
const EQUALS = new RegExp(
  `^(\\)*)${WORDS}(\\)*)\\s*,?\\s*(?:=|\\b(?:equals|equalling|being|giving|gives|makes|making|namely|totals|totalling|which is|is|comes to|amounts to))\\s*(?:a total of\\s+)?((?:approximately|approx\\.?|about|around|circa|c\\.|say)\\s*)?$`,
  "iu",
);
/** "£45,000, comprising £30,000 and £15,000": the answer comes first. */
const ANSWER_FIRST =
  /^,?\s*(?:=|(?:comprises|comprising|is made up of|made up of|consists of|consisting of|being))\s*\(*$/iu;
/** "£10,000, £12,000 and £8,000, a total of £30,000". */
const LISTED = /^(?:,|,?\s+and)\s+$/iu;
const LISTED_TOTAL =
  /^\)?,?\s*\(?(?:a |in |the )?(?:total|totalling|totals|sum)(?:\s+(?:is|of|being))?\s*$/iu;

function operator(sign: string): Operator {
  const word = sign.trim().toLowerCase();
  if (word === "+" || word === "plus") return "+";
  if (["-", "−", "–", "minus", "less"].includes(word)) return "-";
  return ["÷", "/", "divided by"].includes(word) ? "/" : "*";
}

const PRECEDENCE: Readonly<Record<Operator, number>> = { "+": 1, "-": 1, "*": 2, "/": 2 };

/** Standard order of working; null when the brackets do not balance. */
function evaluate(tokens: readonly (number | Operator | "(" | ")")[]): number | null {
  const values: number[] = [];
  const signs: (Operator | "(")[] = [];
  const apply = (): void => {
    const right = values.pop() ?? NaN;
    const left = values.pop() ?? NaN;
    const sign = signs.pop();
    if (sign === "+") values.push(left + right);
    else if (sign === "-") values.push(left - right);
    else if (sign === "*") values.push(left * right);
    else values.push(left / right);
  };
  for (const token of tokens) {
    if (typeof token === "number") values.push(token);
    else if (token === "(") signs.push(token);
    else if (token === ")") {
      while (signs.length > 0 && signs[signs.length - 1] !== "(") apply();
      if (signs.pop() !== "(") return null;
    } else {
      let top = signs[signs.length - 1];
      while (top !== undefined && top !== "(") {
        if (PRECEDENCE[top] < PRECEDENCE[token]) break;
        apply();
        top = signs[signs.length - 1];
      }
      signs.push(token);
    }
  }
  while (signs.length > 0) {
    if (signs[signs.length - 1] === "(") return null;
    apply();
  }
  const [answer] = values;
  return values.length === 1 && answer !== undefined && Number.isFinite(answer) ? answer : null;
}

const isMoney = ({ unit }: Figure): boolean => /^[A-Z]{3}$/u.test(unit);

interface Step {
  readonly sign: Operator;
  readonly closes: number;
  readonly opens: number;
}

/** Percentages are fractions beside other figures, and plain numbers among themselves. */
function operands(terms: readonly Figure[], steps: readonly Step[], result: Figure) {
  const percent = (figure: Figure): boolean => figure.unit === "%";
  if (![...terms, result].some(percent)) return { values: terms.map((t) => t.value), scale: 1 };
  if (
    [...terms, result].every(percent) &&
    steps.every(({ sign }) => sign === "+" || sign === "-")
  ) {
    return { values: terms.map((t) => t.value), scale: 1 };
  }
  const addsPercent = terms.some(
    (term, i) =>
      percent(term) &&
      [steps[i - 1], steps[i]].some((step) => step?.sign === "+" || step?.sign === "-"),
  );
  if (addsPercent) return null;
  return {
    values: terms.map((term) => (percent(term) ? term.value / 100 : term.value)),
    scale: percent(result) ? 100 : 1,
  };
}

function work(
  terms: readonly Figure[],
  steps: readonly Step[],
  opens: number,
  closes: number,
  result: Figure,
  approximate: boolean,
): Pick<Sum, "worked" | "tolerance"> {
  const read = operands(terms, steps, result);
  if (read === null) return { worked: null, tolerance: 0 };
  const run = (values: readonly number[]): number | null => {
    const answer = evaluate([
      ...Array<"(">(opens).fill("("),
      ...values.flatMap((value, i) => {
        const step = steps[i];
        return [
          value,
          ...Array<")">(step?.closes ?? closes).fill(")"),
          ...(step === undefined ? [] : [step.sign]),
          ...Array<"(">(step?.opens ?? 0).fill("("),
        ];
      }),
    ]);
    return answer === null ? null : answer * read.scale;
  };
  const worked = run(read.values);
  if (worked === null) return { worked, tolerance: 0 };
  // A figure shown as £1.2m may stand for anything that rounds to it.
  const slack = terms.reduce((sum, term, i) => {
    if (!term.rounded) return sum;
    const nudge = term.precision / (term.unit === "%" && read.scale * 100 !== 1 ? 100 : 1);
    const moved = run(read.values.map((value, at) => (at === i ? value + nudge : value)));
    return sum + Math.abs((moved ?? worked) - worked);
  }, 0);
  const zeros = /(0*)$/u.exec(String(Math.round(result.value)))?.[1]?.length ?? 0;
  const shown = approximate ? 0.5 * 10 ** zeros : result.precision;
  return { worked, tolerance: Math.max(shown, result.precision) + slack + 1e-9 };
}

/** Every sum in the text with an answer beside it. A sum with no answer states nothing to check. */
export function sumsIn(text: string): Sum[] {
  const figures = figuresIn(text);
  const sums: Sum[] = [];
  let at = 0;
  while (at < figures.length - 1) {
    const first = figures[at] as Figure;
    const terms = [first];
    const steps: Step[] = [];
    let next = at + 1;
    let answer: { result: Figure; closes: number; approximate: boolean } | null = null;
    let listed = false;
    while (next < figures.length) {
      const previous = figures[next - 1] as Figure;
      const figure = figures[next] as Figure;
      const gap = text.slice(previous.end, figure.start);
      const step = listed ? null : BETWEEN.exec(gap);
      // "15% of £200,000" is a sum; "3 of 10 days" is not.
      const partOf = /^o[fn]$/iu.test(step?.[3]?.trim() ?? "") && previous.unit !== "%";
      // "60 hours at £42.50" is a sum; "5 days at 8 hours" and "£40 at 5%" are not.
      const isRate = /^at$/iu.test(step?.[3]?.trim() ?? "");
      const priced = isMoney(figure) && !isMoney(previous) && previous.unit !== "%";
      if (step !== null && !partOf && (!isRate || priced)) {
        const closes = (step[1]?.length ?? 0) + (step[2]?.length ?? 0);
        steps.push({ sign: operator(step[3] ?? ""), closes, opens: step[4]?.length ?? 0 });
        terms.push(figure);
        next += 1;
        continue;
      }
      if (LISTED.test(gap) && (listed || steps.length === 0) && figure.unit === first.unit) {
        listed = true;
        steps.push({ sign: "+", closes: 0, opens: 0 });
        terms.push(figure);
        next += 1;
        continue;
      }
      const equals = listed ? null : EQUALS.exec(gap);
      const total = listed && figure.unit === first.unit && LISTED_TOTAL.test(gap);
      if (steps.length > 0 && (equals !== null || total)) {
        answer = {
          result: figure,
          closes: (equals?.[1]?.length ?? 0) + (equals?.[2]?.length ?? 0),
          approximate: equals?.[3] !== undefined,
        };
      }
      break;
    }
    const before = figures[at - 1];
    if (
      answer === null &&
      steps.length > 0 &&
      before !== undefined &&
      ANSWER_FIRST.test(text.slice(before.end, first.start))
    ) {
      answer = { result: before, closes: 0, approximate: false };
    }
    if (answer !== null) {
      const lead = /\(*$/u.exec(text.slice(0, first.start))?.[0].length ?? 0;
      // "(3 × 4 = 12)": a bracket the sum itself never closes is punctuation.
      const closed = steps.reduce((sum, { closes, opens }) => sum + closes - opens, 0);
      const opens = Math.min(lead, Math.max(0, closed + answer.closes));
      sums.push({
        start: Math.min(first.start, answer.result.start),
        end: Math.max(terms[terms.length - 1]?.end ?? 0, answer.result.end),
        result: answer.result,
        ...work(terms, steps, opens, answer.closes, answer.result, answer.approximate),
      });
    }
    at = Math.max(next, at + 1);
  }
  return sums;
}

/** Whether the text looks like working, whether or not it can be worked out. */
export function looksLikeWorking(text: string): boolean {
  if (sumsIn(text).length > 0) return true;
  const figures = figuresIn(text);
  if (figures.length < 2) return false;
  const gaps = figures.slice(1).map((figure, i) => text.slice(figures[i]?.end ?? 0, figure.start));
  return gaps.some((gap) => BETWEEN.test(gap) || /=/u.test(gap));
}
