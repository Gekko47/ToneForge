/**
 * What has changed since an earlier report or joint statement (SB-22). No AI: the opinions
 * whose words alone do not show a change are handed to `askAboutViews.ts`, which is optional.
 *
 * Practice Direction 35, paragraphs 2.5 and 9.8, asks an expert to explain a change of
 * view. This puts the earlier words beside the present ones and asks whether the change is
 * explained. It never says that a change is wrong, or which version is right.
 */
import {
  compareNoteDates,
  datesIn,
  figuresIn,
  sameFigure,
  type Figure,
} from "../../rules/integrity/notes/figures";
import { DENIES } from "../consistency/argument/denial";
import { overlap, relatedIn } from "../consistency/argument/related";
import {
  isAssumption,
  isOwnOpinion,
  isPartyAccount,
  rootsOf,
  type ReportSentence,
} from "../consistency/argument/sentences";
import { firmness } from "../consistency/argument/strength";
import { scanSentences } from "../structure/sentences";
import type { DocumentStructure } from "../structure/types";
import type { EarlierParagraph } from "./readDocx";

export type ChangeKind = "figure" | "date" | "conclusion" | "firmness" | "removed" | "view";

export interface EarlierPlace {
  readonly text: string;
  readonly section: string;
  readonly start: number;
  readonly end: number;
  /** Empty for the earlier report, which is not open in Word. */
  readonly nodeId: string;
}

export interface ReportChange {
  readonly key: string;
  readonly kind: ChangeKind;
  readonly before: EarlierPlace;
  /** Left out where nothing like it was found. */
  readonly now?: EarlierPlace;
  /** What differs, as each report writes it. */
  readonly was?: string;
  readonly is?: string;
}

export interface EarlierComparison {
  readonly changes: readonly ReportChange[];
  /** Sentences of the earlier report. */
  readonly read: number;
  readonly same: number;
  /** Opinions worded differently, where no change of substance could be seen. */
  readonly reworded: number;
  /** Other sentences with nothing like them in the present report. */
  readonly missing: number;
  /** Earlier opinions the words alone do not settle, with the present ones nearest to each. */
  readonly unsettled: readonly UnsettledView[];
}

export interface UnsettledView {
  /** The change already listed for it, if its words suggest that it is gone. */
  readonly key?: string;
  readonly before: EarlierPlace;
  readonly now: readonly EarlierPlace[];
}

type Sentence = ReportSentence & { readonly nodeId: string; readonly plain: string };

const plainOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}£$€%]+/gu, " ")
    .trim();

interface Paragraph extends EarlierParagraph {
  readonly nodeId: string;
  readonly start: number;
}

function sentencesOf(paragraphs: readonly Paragraph[], prefix: string): Sentence[] {
  let section = "";
  let order = 0;
  return paragraphs.flatMap(({ text, heading, nodeId, start }) => {
    if (heading) {
      section = text;
      return [];
    }
    return scanSentences(text).map((span): Sentence => {
      order += 1;
      const own = text.slice(span.start, span.end);
      return {
        id: `${prefix}${order}`,
        text: own,
        inContext: own,
        plain: plainOf(own),
        start: start + span.start,
        end: start + span.end,
        section,
        sectionId: section,
        paragraphId: nodeId,
        nodeId,
        order,
        claims: [],
        // Numbers are what may have changed, so they do not say what a sentence is about.
        roots: new Set([...rootsOf(own)].filter((root) => !/\d/.test(root))),
      };
    });
  });
}

const NOT_THE_REPORT = new Set(["header", "footer", "footnote", "endnote", "comment"]);
const fromStructure = ({ blocks }: DocumentStructure): Paragraph[] =>
  blocks.flatMap(({ kind, text, nodeId, documentStart, eligibility }) =>
    NOT_THE_REPORT.has(kind) || eligibility.reasons.some((reason) => /^style:toc/i.test(reason))
      ? []
      : [{ text, heading: kind === "heading", nodeId, start: documentStart }],
  );

const place = ({ text, section, start, end, nodeId }: Sentence): EarlierPlace => ({
  text,
  section,
  start,
  end,
  nodeId,
});

const NAMES = /(?<![.!?]\s|^)\b[A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+)*/gu;
const PARTIES =
  /\b(?:claimant|defendant|respondent|employer|contractor|sub-?contractor|architect|engineer|supplier|landlord|tenant|buyer|seller|owner|designer|insurer|client)s?\b/gi;
const CAUSE =
  /\b(?:caused by|due to|the (?:result|cause|consequence) of|resulted from|because of|attributable to|arose from|the cause (?:is|was)|responsib(?:le|ility)[^.]{0,30}(?:is|with|of))\s+([^.;,]{3,80})/i;

/** The names of the people and companies an opinion is about. */
function namesIn(text: string): Set<string> {
  const months =
    /^(?:January|February|March|April|May|June|July|August|September|October|November|December|I)$/;
  return new Set(
    [...text.matchAll(NAMES), ...text.matchAll(PARTIES)]
      .map(([name]) => name.toLowerCase().replace(/['’]s$/, ""))
      .filter((name) => !months.test(name.replace(/^./, (first) => first.toUpperCase()))),
  );
}

/** "The cause of the collapse was scour". */
const CAUSE_WAS = /\bcause of [^.;,]{3,60}? (?:is|was) ([^.;,]{3,80})/i;

/** "The roof leaked because the joint was open": what happened, then why. */
const HAPPENED_BECAUSE =
  /^(.*\b(?:failed|cracked|collapsed|leaked|flooded|broke|moved|settled|sank|occurred|happened|arose|(?:was|were) (?:late|delayed|damaged)))\b,? because (?!of\b)([^.;]{3,120})/i;

/** Two accounts of one event are about the same thing, however unlike their reasons. */
function likeness(a: Sentence, b: Sentence): number {
  const [one, other] = [HAPPENED_BECAUSE.exec(a.text)?.[1], HAPPENED_BECAUSE.exec(b.text)?.[1]];
  const alike = overlap(a, b);
  if (one === undefined || other === undefined) return alike;
  const [event, present] = [rootsOf(one), rootsOf(other)].map(
    (roots) => new Set([...roots].filter((root) => !/^(?:opinion|view)/.test(root))),
  );
  if (event === undefined || present === undefined || event.size < 2) return alike;
  return [...event].every((root) => present.has(root)) ? Math.max(alike, ALIKE) : alike;
}

function causeOf(text: string): Set<string> {
  const phrase =
    HAPPENED_BECAUSE.exec(text)?.[2] ?? (CAUSE_WAS.exec(text) ?? CAUSE.exec(text))?.[1];
  return phrase === undefined ? new Set() : rootsOf(phrase);
}

const apart = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size > 0 && b.size > 0 && ![...a].some((item) => b.has(item));

/** The first figure of the earlier sentence that the present one gives another value for. */
function changedFigure(before: string, now: string): [string, string] | null {
  const [old, present] = [figuresIn(before), figuresIn(now)];
  const without = (own: readonly Figure[], others: readonly Figure[]): Figure[] =>
    own.filter((figure) => !others.some((other) => sameFigure(figure, other)));
  const fresh = without(present, old);
  for (const figure of without(old, present)) {
    const other = fresh.find(({ unit }) => unit === figure.unit);
    if (other !== undefined) return [figure.raw.trim(), other.raw.trim()];
  }
  return null;
}

function changedDate(before: string, now: string): [string, string] | null {
  const [old, present] = [datesIn(before), datesIn(now)];
  const kept = (a: (typeof old)[number], others: typeof old): boolean =>
    others.some((b) => compareNoteDates(a, b) !== "differs");
  const gone = old.find((date) => !kept(date, present));
  const fresh = present.find((date) => !kept(date, old));
  return gone === undefined || fresh === undefined ? null : [gone.raw, fresh.raw];
}

/** One thing against its opposite. "Un-" words count as a denial already. */
const OPPOSITES: readonly (readonly [RegExp, RegExp])[] = [
  [/\b(?:adequate|sufficient)\b/i, /\b(?:inadequate|insufficient)\b/i],
  [/\b(?:agree|accept)\b/i, /\b(?:disagree|reject)\b/i],
  [/(?<!non-)\bcritical\b/i, /\bnon-critical\b/i],
  [/\b(?:repaired|repair)\b/i, /\b(?:replaced|replacement|replace|rebuilt)\b/i],
];
const opposed = (a: string, b: string): boolean =>
  OPPOSITES.some(
    ([one, other]) =>
      (one.test(a) && other.test(b) && !other.test(a) && !one.test(b)) ||
      (other.test(a) && one.test(b) && !one.test(a) && !other.test(b)),
  );

const isView = (sentence: Sentence): boolean =>
  !isPartyAccount(sentence) &&
  !isAssumption(sentence) &&
  !/\?\s*$/.test(sentence.text) &&
  (isOwnOpinion(sentence) ||
    /\b(?:summary|conclusions?|opinions?|agreed|joint)\b/i.test(sentence.section) ||
    CAUSE.test(sentence.text) ||
    /\bcauses? of\b/i.test(sentence.text));

/**
 * Among sentences equally like the earlier one, that which also states its kind of figure or
 * date is the new version of it. "As stated above" is not, and would hide a changed figure.
 */
function versionOf(
  before: Sentence,
  versions: readonly { readonly other: Sentence; readonly alike: number }[],
): Sentence | undefined {
  const [first] = versions;
  const states = ({ text }: Sentence): boolean =>
    changedFigure(before.text, text) !== null || changedDate(before.text, text) !== null;
  const repeats = ({ text }: Sentence): boolean =>
    figuresIn(before.text).some((own) => figuresIn(text).some((it) => sameFigure(own, it)));
  const tied = versions.filter(({ alike }) => alike === first?.alike).map(({ other }) => other);
  return tied.find(repeats) ?? tied.find(states) ?? first?.other;
}

type Difference = Pick<ReportChange, "kind" | "was" | "is">;

function differenceBetween(before: Sentence, now: Sentence): Difference | null {
  const figure = changedFigure(before.text, now.text);
  if (figure !== null) return { kind: "figure", was: figure[0], is: figure[1] };
  const date = changedDate(before.text, now.text);
  if (date !== null) return { kind: "date", was: date[0], is: date[1] };
  if (!isView(before) && !isView(now)) return null;
  if (
    // "Not adequate" and "inadequate" agree: one denies, and the other is the opposite.
    (DENIES.test(before.text) !== DENIES.test(now.text)) !== opposed(before.text, now.text) ||
    apart(namesIn(before.text), namesIn(now.text)) ||
    apart(causeOf(before.text), causeOf(now.text))
  ) {
    return { kind: "conclusion" };
  }
  return firmness(before.text).level === firmness(now.text).level ? null : { kind: "firmness" };
}

/** Sentences this alike are taken to be about the same thing. */
const ALIKE = 0.6;
/** An opinion that names another cause or person shares fewer words with its older form. */
const ALIKE_VIEWS = 0.5;
/** Less than this, and an earlier opinion has nothing like it now. */
const UNLIKE = 0.4;
const FEWEST_WORDS = 2;
/** Present opinions offered for each earlier one. */
const NEAREST = 5;

export function compareReports(
  earlier: readonly EarlierParagraph[],
  structure: DocumentStructure,
): EarlierComparison {
  const before = sentencesOf(
    earlier.map((paragraph) => ({ ...paragraph, nodeId: "", start: 0 })),
    "b",
  );
  const now = sentencesOf(fromStructure(structure), "n");
  const written = new Set(now.map(({ plain }) => plain));
  const known = new Set(before.map(({ plain }) => plain));
  const related = relatedIn(now);
  const byId = new Map(now.map((sentence) => [sentence.id, sentence]));
  const changes: ReportChange[] = [];
  const unsettled: UnsettledView[] = [];
  const views = new Set(
    now.filter((own) => isView(own) && !known.has(own.plain)).map(({ id }) => id),
  );
  let [same, reworded, missing] = [0, 0, 0];
  before.forEach((sentence) => {
    if (written.has(sentence.plain)) {
      same += 1;
      return;
    }
    if (sentence.roots.size < FEWEST_WORDS) return;
    const near = related(sentence, () => true, { limit: 12 }).flatMap(({ id }) => {
      const other = byId.get(id);
      return other === undefined ? [] : [{ other, alike: likeness(sentence, other) }];
    });
    // A sentence that has not changed is not a new version of another one.
    const versions = near
      .filter(
        ({ other, alike }) =>
          alike >= (isView(sentence) && isView(other) ? ALIKE_VIEWS : ALIKE) &&
          !known.has(other.plain),
      )
      .sort((a, b) => b.alike - a.alike);
    const best = versionOf(sentence, versions);
    const report = (change: Difference, other?: Sentence): void => {
      changes.push({
        key: `${change.kind}|${sentence.plain}|${other?.plain ?? ""}`,
        ...change,
        before: place(sentence),
        ...(other === undefined ? {} : { now: place(other) }),
      });
    };
    const leaveOpen = (key?: string): void => {
      const nearest = related(sentence, ({ id }) => views.has(id), { limit: NEAREST });
      const offered = nearest.flatMap(({ id }) => byId.get(id) ?? []).map(place);
      if (offered.length === 0) return;
      unsettled.push({
        ...(key === undefined ? {} : { key }),
        before: place(sentence),
        now: offered,
      });
    };
    if (best === undefined) {
      const gone = isOwnOpinion(sentence) && !near.some(({ alike }) => alike >= UNLIKE);
      if (gone) report({ kind: "removed" });
      if (isView(sentence)) leaveOpen(gone ? changes.at(-1)?.key : undefined);
      else missing += 1;
      return;
    }
    const difference = differenceBetween(sentence, best);
    if (difference !== null) report(difference, best);
    else if (isView(sentence)) {
      reworded += 1;
      leaveOpen();
    }
  });
  return { changes, read: before.length, same, reworded, missing, unsettled };
}
