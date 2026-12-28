/** Sums written in a sentence: products, totals, shares and changes (SB-13). */
import { sumsIn } from "../integrity/notes/calculation";
import { figuresIn, writtenFigure, type Figure } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import { NOTHING, type FigureCheck, type FigureDifference } from "./types";

type Reader = (text: string, figures: readonly Figure[]) => Worked[];

/** One sum: what it comes to, how far rounding may move it, and what the text gives. */
interface Worked {
  readonly start: number;
  readonly end: number;
  readonly working: string;
  readonly worked: number;
  readonly slack: number;
  readonly stated: Figure;
}

const slackOf = (figure: Figure): number => (figure.rounded ? figure.precision : 0);
const isCount = (figure: Figure): boolean => !/^[A-Z]{3}$|^%$/u.test(figure.unit);

/** Pence and whole pounds are both ordinary roundings of money; a count of days is not. */
const statedSlack = (figure: Figure): number =>
  isCount(figure) && Number.isInteger(figure.value) && !figure.rounded ? 0 : figure.precision;

/** "£21,350 per week. I allow 26 weeks, which gives £555,100." */
const RATE = /^\s*(?:per|an?|each|\/)\s*(day|week|month|year|hour|m2|m²|m3|m³|m|kg|tonne)\b/iu;
const GIVES =
  /^[^.;£$€\d]{0,30}?\b(?:which (?:is|gives|comes to|makes)|giving|gives|is|being|equals|totals|comes to|amounts to|a total of|at a cost of|costs|cost)\s*$/iu;
const readRates: Reader = (text, figures) =>
  figures.flatMap((rate, i) => {
    const per = RATE.exec(text.slice(rate.end));
    const [count, stated] = [figures[i + 1], figures[i + 2]];
    if (per === null || count === undefined || stated === undefined) return [];
    const unit = (per[1] ?? "").toLowerCase().replace("²", "2").replace("³", "3");
    const gap = text.slice(rate.end + per[0].length, count.start);
    if (isCount(rate) || count.unit !== unit || stated.unit !== rate.unit) return [];
    if (gap.length > 60 || !GIVES.test(text.slice(count.end, stated.start))) return [];
    return [
      {
        start: rate.start,
        end: stated.end,
        working: `${rate.raw} × ${count.raw}`,
        worked: rate.value * count.value,
        slack: slackOf(rate) * count.value + slackOf(count) * rate.value,
        stated,
      },
    ];
  });

/** Words between two figures that say they are not simply added. */
const NOT_ADDED =
  /\b(?:at|between|but|compared|deduct\w*|each|except|excluding|from|instead|less|minus|no|not|only|or|out|over and above|planned|rather|than|to|versus|whereas|which|while|within)\b|[;:=×]|\bof the\b/iu;
const TOTAL_AFTER =
  /^[^.;£$€]{0,28}?(?:\ba total of|\bcomes? to|\bgives|\bin all,?|\btotalling|\bin total,?|\bmaking|\bgiving|\bwhich gives|\bthe total being|\btogether)\s*$/iu;
/** "£20,000 and £30,000 in June, and a total of £80,000 that year" is another total. */
const OTHER_TOTAL = /\band\s+(?:a|in)\s+total(?:\s+of)?\s*$/iu;
const PARTS_FOLLOW =
  /^[^.;\d£$€]{0,40}?(?:(?:,|\()\s*(?:being|that is|namely)|\b(?:compris(?:es|ing)|made up of|consist(?:s|ing)(?:\s+(?:only|solely|entirely))?\s+of))\s+(?:only\s+)?(?:the\s+)?(?:(?:same\s+)?\p{Ll}+\s+){0,3}$/iu;

const joined = (text: string, parts: readonly Figure[]): boolean =>
  parts.slice(1).every((part, i) => {
    const gap = text.slice(parts[i]?.end ?? 0, part.start);
    return gap.length <= 90 && /,|\band\b|\bplus\b/iu.test(gap) && !NOT_ADDED.test(gap);
  });

/** "14 weeks for the frame and 9 weeks for the envelope, a total of 23 weeks", either way round. */
const readTotals: Reader = (text, figures) =>
  sentencesOf(text).flatMap((sentence) => {
    const inside = figures.filter((f) => f.start >= sentence.start && f.end <= sentence.end);
    const found = inside.flatMap((stated, at): Worked[] => {
      const before = inside.slice(0, at).filter(() => at > 0);
      const last = before[before.length - 1];
      const after = inside.slice(at + 1);
      const [next] = after;
      const lead = text.slice(last?.end ?? 0, stated.start);
      const totals = last !== undefined && TOTAL_AFTER.test(lead) && !OTHER_TOTAL.test(lead);
      const parted = next !== undefined && PARTS_FOLLOW.test(text.slice(stated.end, next.start));
      const parts = totals ? before : parted ? after : [];
      if (parts.length < 2 || parts.some(({ unit }) => unit !== stated.unit)) return [];
      if (stated.unit === "" || !joined(text, parts)) return [];
      // "£10 a week and £20 a week" are rates; so is "7 hours a day".
      if (parts.some((part) => RATE.test(text.slice(part.end)))) return [];
      return [
        {
          start: Math.min(stated.start, parts[0]?.start ?? 0),
          end: Math.max(stated.end, parts[parts.length - 1]?.end ?? 0),
          working: parts.map(({ raw }) => raw).join(" + "),
          worked: parts.reduce((sum, { value }) => sum + value, 0),
          slack: parts.reduce((sum, part) => sum + slackOf(part), 0),
          stated,
        },
      ];
    });
    return found;
  });

/** "Deducting £12,000 from £50,000 leaves £38,000." */
const readDeductions: Reader = (text, figures) =>
  figures.flatMap((taken, i): Worked[] => {
    const [from, stated] = [figures[i + 1], figures[i + 2]];
    if (from === undefined || stated === undefined) return [];
    if (new Set([taken.unit, from.unit, stated.unit]).size > 1 || taken.unit === "%") return [];
    const said =
      /\b(?:deduct\w*|subtract\w*|taking)\s+(?:the\s+)?$/iu.test(text.slice(0, taken.start)) &&
      /^[^.;]{0,40}?\bfrom\s+(?:the\s+)?$/iu.test(text.slice(taken.end, from.start)) &&
      /^[^.;]{0,24}?\b(?:leaves|leaving|gives|giving)\s+$/iu.test(
        text.slice(from.end, stated.start),
      );
    if (!said) return [];
    return [
      {
        start: taken.start,
        end: stated.end,
        working: `${from.raw} less ${taken.raw}`,
        worked: from.value - taken.value,
        slack: slackOf(from) + slackOf(taken),
        stated,
      },
    ];
  });

const RISE = /\b(?:increase[ds]?|rose|rise|rises|grew|growth|up)\b/iu;
const FALL = /\b(?:decrease[ds]?|fell|fall|falls|dropped|drop|reduc\w+|declin\w+|down|loss)\b/iu;

/** "fell by 25%, from £8.2 million to £6.15 million", and "from A to B, a fall of C". */
const readChanges: Reader = (text, figures) =>
  sentencesOf(text).flatMap((sentence) => {
    const inside = figures.filter((f) => f.start >= sentence.start && f.end <= sentence.end);
    const words = text.slice(sentence.start, sentence.end);
    if (inside.length !== 3 || RISE.test(words) === FALL.test(words)) return [];
    const at = inside.findIndex((from, i) => {
      const to = inside[i + 1];
      if (to === undefined || to.unit !== from.unit) return false;
      // Bare numbers are compared only with a share: "from 40 to 60, an increase of 50%".
      if (from.unit === "" && !inside.some(({ unit }) => unit === "%")) return false;
      const lead = /\bfrom\s+(?:about\s+)?$/iu.test(text.slice(sentence.start, from.start));
      return lead && /^[^.;]{0,24}?\bto\s+(?:about\s+)?$/iu.test(text.slice(from.end, to.start));
    });
    const [from, to] = [inside[at], inside[at + 1]];
    const stated = inside.find((figure) => figure !== from && figure !== to);
    if (from === undefined || to === undefined || stated === undefined) return [];
    const change = Math.abs(to.value - from.value);
    const isShare = stated.unit === "%" && from.unit !== "%";
    // "by" or "of" ties the figure to the change, and not to something else in the sentence.
    if (!/\b(?:by|of)\s+(?:about\s+|some\s+)?$/iu.test(text.slice(sentence.start, stated.start))) {
      return [];
    }
    if ((!isShare && stated.unit !== from.unit) || from.value === 0) return [];
    const slack = slackOf(from) + slackOf(to);
    return [
      {
        start: inside[0]?.start ?? 0,
        end: inside[2]?.end ?? 0,
        working: `${from.raw} to ${to.raw}`,
        worked: isShare ? (change / from.value) * 100 : change,
        slack: isShare ? (slack / from.value) * 100 : slack,
        stated,
      },
    ];
  });

const SHARE_AFTER =
  /^[^.;\d]{0,30}?(?:\(\s*(?:or\s+)?|,\s*(?:or|which is|that is|representing|which represents|equal to|equivalent to)\s+)$/iu;

/** "£41,633 is 7.5% of £555,100", and "36 of the 45 days (80%)". */
const readShares: Reader = (text, figures) =>
  figures.flatMap((part, i): Worked[] => {
    const [second, third] = [figures[i + 1], figures[i + 2]];
    if (second === undefined || third === undefined) return [];
    const [one, two] = [text.slice(part.end, second.start), text.slice(second.end, third.start)];
    const named =
      second.unit === "%" &&
      third.unit === part.unit &&
      part.unit !== "%" &&
      /^[^.;\d]{0,24}?\b(?:is|was|represents|equals|being|or)\s+$/iu.test(one) &&
      /^\s*of\s+(?:the\s+)?$/iu.test(two);
    const counted =
      third.unit === "%" &&
      (part.unit === "" || part.unit === second.unit) &&
      second.unit !== "%" &&
      /^\s+(?:out\s+)?of\s+(?:the\s+|those\s+)?$/iu.test(one) &&
      SHARE_AFTER.test(two);
    // "Of the £500,000 claimed, £125,000 (or 25%)": the whole comes first.
    const led =
      third.unit === "%" &&
      part.unit === second.unit &&
      second.unit !== "%" &&
      /\bof\s+(?:the\s+)?$/iu.test(text.slice(0, part.start)) &&
      /^[^.;\d]{0,40},\s+(?:only\s+|some\s+)?$/u.test(one) &&
      SHARE_AFTER.test(two);
    if (led) return share(second, part, third, part.start);
    if (!named && !counted) return [];
    const [whole, stated] = named ? [third, second] : [second, third];
    return share(part, whole, stated, part.start);
  });

/** What one figure is as a share of another, against the share the text gives. */
function share(part: Figure, whole: Figure, stated: Figure, start: number): Worked[] {
  if (whole.value === 0) return [];
  return [
    {
      start,
      end: Math.max(whole.end, stated.end),
      working: `${part.raw} of ${whole.raw}`,
      worked: (part.value / whole.value) * 100,
      slack: ((slackOf(part) + slackOf(whole)) / whole.value) * 100,
      stated,
    },
  ];
}

/** An answer the author calls approximate may be rounded to its last figure that is not 0. */
const ABOUT =
  /\b(?:about|approximately|approx\.?|around|circa|c\.|some|roughly|say|nearly|over)\s*$/iu;
function approximately(text: string, stated: Figure): number {
  if (!ABOUT.test(text.slice(0, stated.start))) return 0;
  const zeros = /(0*)$/u.exec(String(Math.round(stated.value)))?.[1]?.length ?? 0;
  return Math.max(0.5 * 10 ** zeros, stated.value * 0.01);
}

export function checkSums(text: string): FigureCheck {
  const figures = figuresIn(text);
  if (figures.length < 3) return NOTHING;
  const differences: FigureDifference[] = [];
  let read = 0;
  let unread = 0;
  const report = (start: number, end: number, message: string): void => {
    if (differences.some((other) => start < other.end && other.start < end)) return;
    differences.push({ kind: "sum", start, end, message });
  };
  sumsIn(text).forEach(({ start, end, worked, tolerance, result }) => {
    if (worked === null) {
      unread += 1;
      return;
    }
    read += 1;
    if (Math.abs(worked - result.value) <= tolerance + approximately(text, result)) return;
    const comes = writtenFigure(worked, result);
    report(start, end, `This sum comes to ${comes}; the text gives ${result.raw}.`);
  });
  [readRates, readTotals, readDeductions, readChanges, readShares].forEach((reader) =>
    reader(text, figures).forEach(({ start, end, working, worked, slack, stated }) => {
      read += 1;
      const allowed = slack + statedSlack(stated) + approximately(text, stated) + 1e-6;
      if (Math.abs(worked - stated.value) <= allowed) return;
      const comes = writtenFigure(Math.round(worked * 100) / 100, stated);
      report(start, end, `${working} is ${comes}; the text gives ${stated.raw}.`);
    }),
  );
  return { differences, read, unread };
}
